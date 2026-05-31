// Cross-platform file export. On native iOS/Android we write the payload to the app's
// cache directory and open the OS share sheet (Save to Files, AirDrop, Mail, …) because
// a WKWebView blocks ordinary <a download> blob downloads. On the web we fall back to the
// classic anchor-download.

import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

// Export `content` (a UTF-8 string) as a file named `filename`. Returns "shared" | "downloaded".
export async function exportTextFile(filename, content, mimeType = "text/plain") {
  if (Capacitor.isNativePlatform()) {
    // Write to cache, get a file:// URI, then share it.
    await Filesystem.writeFile({
      path: filename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { uri } = await Filesystem.getUri({ path: filename, directory: Directory.Cache });
    await Share.share({
      title: filename,
      url: uri,
      dialogTitle: "Export ZyncFin data",
    });
    return "shared";
  }

  // Web: classic blob download.
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
