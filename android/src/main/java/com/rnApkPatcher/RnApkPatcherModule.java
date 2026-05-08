package com.rnApkPatcher;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.FileProvider;
import com.facebook.react.bridge.*;

import java.io.*;
import java.security.MessageDigest;

public class RnApkPatcherModule extends ReactContextBaseJavaModule {

    static { System.loadLibrary("bspatch"); }

    private native int nativeApplyBsPatch(String oldFile, String patchFile, String newFile);

    public RnApkPatcherModule(ReactApplicationContext ctx) { super(ctx); }

    @Override public String getName() { return "RnApkPatcher"; }

    @ReactMethod
    public void applyBsPatch(String oldPath, String patchPath, String newPath, Promise promise) {
        try {
            new File(newPath).getParentFile().mkdirs();
            int result = nativeApplyBsPatch(oldPath, patchPath, newPath);
            if (result == 0) promise.resolve(true);
            else promise.reject("BSPATCH_ERROR", "bspatch failed with code: " + result);
        } catch (Exception e) { promise.reject("BSPATCH_ERROR", e.getMessage()); }
    }

    @ReactMethod
    public void installApk(String apkPath, Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            File file = new File(apkPath);
            if (!file.exists()) { promise.reject("NOT_FOUND", "APK not found: " + apkPath); return; }

            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                Uri uri = FileProvider.getUriForFile(ctx,
                    ctx.getPackageName() + ".rnapkpatcher.provider", file);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else {
                intent.setDataAndType(Uri.fromFile(file), "application/vnd.android.package-archive");
            }
            ctx.startActivity(intent);
            promise.resolve(true);
        } catch (Exception e) { promise.reject("INSTALL_ERROR", e.getMessage()); }
    }

    @ReactMethod
    public void getCurrentApkPath(Promise promise) {
        try { promise.resolve(getReactApplicationContext().getPackageCodePath()); }
        catch (Exception e) { promise.reject("ERROR", e.getMessage()); }
    }

    @ReactMethod
    public void getChecksum(String filePath, String algo, Promise promise) {
        try {
            MessageDigest md = MessageDigest.getInstance(algo.equalsIgnoreCase("md5") ? "MD5" : "SHA-256");
            InputStream fis = new FileInputStream(filePath);
            byte[] buf = new byte[8192]; int n;
            while ((n = fis.read(buf)) != -1) md.update(buf, 0, n);
            fis.close();
            StringBuilder sb = new StringBuilder();
            for (byte b : md.digest()) sb.append(String.format("%02x", b));
            promise.resolve(sb.toString());
        } catch (Exception e) { promise.reject("CHECKSUM_ERROR", e.getMessage()); }
    }
}
