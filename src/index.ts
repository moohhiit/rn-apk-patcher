import { NativeModules, Platform, PermissionsAndroid } from 'react-native';
import RNFS from 'react-native-fs';

// ─── Types ────────────────────────────────────────────────────────────────────

export type UpdateStage =
  | 'downloading'   // Fetching the patch from your URL
  | 'patching'      // Building the new APK (native bspatch)
  | 'installing'    // Opening the system installer
  | 'done'          // All finished ✅
  | 'error';        // Something went wrong ❌

export interface UpdateProgress {
  stage: UpdateStage;
  percent: number;       // 0–100
  message: string;       // Human-readable status
  bytesDownloaded?: number;
  totalBytes?: number;
}

export interface UpdateResult {
  success: boolean;
  error?: string;
  durationMs?: number;
}

export type ProgressCallback = (progress: UpdateProgress) => void;

// ─── Internal Native Module ───────────────────────────────────────────────────

const Native = NativeModules.RnApkPatcher ?? (() => {
  const err = () => { throw new Error('rn-apk-patcher: native module not found. Run `npx react-native run-android` to rebuild.'); };
  return new Proxy({}, { get: () => err });
})();

// ─── Constants ────────────────────────────────────────────────────────────────

const APK_DIR  = `${RNFS.DocumentDirectoryPath}/.rnapkpatcher`;
const OLD_APK  = `${APK_DIR}/base.apk`;
const NEW_APK  = `${APK_DIR}/update.apk`;
const PATCH_TMP = `${APK_DIR}/patch.tmp`;

// ─── THE ONE FUNCTION YOU NEED ────────────────────────────────────────────────

/**
 * `updateApp` — download a patch, apply it, and install the new APK.
 *
 * That's it. One call. Everything else is handled for you.
 *
 * @example
 * ```ts
 * import { updateApp } from 'rn-apk-patcher';
 *
 * await updateApp('https://your-server.com/update.bsdiff', (p) => {
 *   console.log(`${p.percent}% — ${p.message}`);
 * });
 * ```
 *
 * @param patchUrl   - Direct URL to your `.bsdiff` patch file
 * @param onProgress - Optional callback to track progress (0–100%)
 * @param checksum   - Optional SHA-256 of the new APK for verification
 */
export async function updateApp(
  patchUrl: string,
  onProgress?: ProgressCallback,
  checksum?: string,
): Promise<UpdateResult> {
  if (Platform.OS !== 'android') {
    return { success: false, error: 'rn-apk-patcher only supports Android.' };
  }

  const started = Date.now();
  const emit = (stage: UpdateStage, percent: number, message: string, extra?: Partial<UpdateProgress>) =>
    onProgress?.({ stage, percent, message, ...extra });

  try {
    // ── Ensure storage directory exists ───────────────────────────
    await RNFS.mkdir(APK_DIR);

    // ── Save base APK on first run (or if missing) ─────────────────
    const hasBase = await RNFS.exists(OLD_APK);
    if (!hasBase) {
      emit('downloading', 2, 'Saving current app as base...');
      const currentApk: string = await Native.getCurrentApkPath();
      await RNFS.copyFile(currentApk, OLD_APK);
    }

    // ── Download patch ─────────────────────────────────────────────
    emit('downloading', 5, 'Downloading update...');

    await RNFS.downloadFile({
      fromUrl: patchUrl,
      toFile: PATCH_TMP,
      progress: ({ bytesWritten, contentLength }) => {
        const pct = contentLength > 0
          ? Math.round((bytesWritten / contentLength) * 55) + 5
          : 30;
        emit('downloading', pct, 'Downloading update...', {
          bytesDownloaded: bytesWritten,
          totalBytes: contentLength,
        });
      },
      progressDivider: 1,
    }).promise;

    // ── Apply patch natively (bspatch) ─────────────────────────────
    emit('patching', 62, 'Applying update...');
    await Native.applyBsPatch(OLD_APK, PATCH_TMP, NEW_APK);
    await RNFS.unlink(PATCH_TMP).catch(() => {});

    // ── Optional checksum verify ───────────────────────────────────
    if (checksum) {
      emit('patching', 88, 'Verifying update...');
      const actual: string = await Native.getChecksum(NEW_APK, 'sha256');
      if (actual.toLowerCase() !== checksum.toLowerCase()) {
        await RNFS.unlink(NEW_APK).catch(() => {});
        return { success: false, error: 'Checksum mismatch — update file may be corrupted.' };
      }
    }

    // ── Request install permission (Android 8+) ────────────────────
    if (Platform.Version >= 26) {
      await PermissionsAndroid.request(
        'android.permission.REQUEST_INSTALL_PACKAGES' as any,
      );
    }

    // ── Install ────────────────────────────────────────────────────
    emit('installing', 95, 'Installing update...');
    await Native.installApk(NEW_APK);

    // ── Promote new → base for next update ────────────────────────
    await RNFS.unlink(OLD_APK).catch(() => {});
    await RNFS.moveFile(NEW_APK, OLD_APK);

    emit('done', 100, 'Update installed!');
    return { success: true, durationMs: Date.now() - started };

  } catch (err: any) {
    emit('error', 0, err?.message ?? 'Unknown error');
    return { success: false, error: err?.message, durationMs: Date.now() - started };
  }
}

// ─── Optional helpers (for advanced use) ─────────────────────────────────────

/**
 * Manually reset the saved base APK.
 * Only needed if you want to force a full re-baseline.
 */
export async function resetBase(): Promise<void> {
  await RNFS.unlink(OLD_APK).catch(() => {});
  const currentApk: string = await Native.getCurrentApkPath();
  await RNFS.mkdir(APK_DIR);
  await RNFS.copyFile(currentApk, OLD_APK);
}

/**
 * Delete all cached APK files to free up space.
 */
export async function clearCache(): Promise<void> {
  const exists = await RNFS.exists(APK_DIR);
  if (exists) await RNFS.unlink(APK_DIR);
}
