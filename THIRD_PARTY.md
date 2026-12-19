# Third-party software

The [MIT license](LICENSE) covers original Timbre source code. Third-party software, fonts and artwork retain their own licenses. Neither recorded music nor online service data is included in the source release. The screenshots use synthetic audio and the player's built-in artwork.

## Files included in this tree

| Component | Use | License and upstream source |
| --- | --- | --- |
| pinyin-pro 3.29.5 | Music library search | [MIT](vendor/pinyin-pro.LICENSE) · [source](https://github.com/zh-lx/pinyin-pro) |
| QR Code Generator 1.4.4 | Pairing code | [MIT](vendor/qrcode.LICENSE) · [source](https://github.com/kazuhikoarase/qrcode-generator) |
| @breezystack/lamejs 1.2.7 | MP3 encoding | [LGPL](vendor/LGPL-3.0.LICENSE) · [GPL text](vendor/GPL-3.0.LICENSE) · [upstream source](https://github.com/breezystack/lamejs) · [versioned source package](https://registry.npmjs.org/@breezystack/lamejs/-/lamejs-1.2.7.tgz) |
| ZXing Core 3.5.3 | Reading QR codes on Android | [Apache 2.0](vendor/zxing.LICENSE) · [source](https://github.com/zxing/zxing/tree/zxing-3.5.3/core) |

The MP3 encoder is used unmodified, with the public Mp3Encoder interface. To replace or debug it, build a compatible IIFE from the encoder source, substitute vendor/lamejs.iife.js, and follow the build instructions in README.md. No proprietary build tools, original signing key or restricted interfaces are needed to make and run a modified build. For Android, use a separate signing key and install on a test device. The Android build obtains ZXing from Maven Central and checks its digest.

## Build and runtime components

The dependency list is in package.json and bun.lock. The renderer includes Manrope from Fontsource, Lucide icons and music-metadata with its browser dependencies. The build collects their license texts for the open-source notices in Settings. Electron's license and Chromium's third-party notices accompany the Windows runtime. External FFmpeg is optional and is not distributed as a standalone executable by this project.

## Optional online data

Manual searches and opt-in matching may use MusicBrainz, Cover Art Archive, Deezer, LRCLIB, Wikidata or Wikipedia, depending on the platform and feature. Service terms, attribution requirements and rights to associated recordings, images, biographies and lyrics are separate from this repository's license.
