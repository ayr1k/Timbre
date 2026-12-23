param([string]$Sdk=$env:ANDROID_HOME, [string]$Store=$env:TIMBRE_STORE, [string]$Alias="timbre", [switch]$Prebuilt, [string]$Runtime="node", [SecureString]$StorePassword, [string]$ExpectedSigner)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Join-Path $PSScriptRoot '..')
if(!$Sdk){$Sdk='build/sdk'}
$Sdk=(Resolve-Path -LiteralPath $Sdk).Path
$bt=Join-Path $Sdk 'build-tools/36.0.0'
if(!(Test-Path -LiteralPath $bt)){$bt=Join-Path $Sdk 'android-16'}
$platform=Join-Path $Sdk 'platforms/android-36/android.jar'
if(!(Test-Path -LiteralPath $platform)){$platform=Join-Path $Sdk 'android-36/android.jar'}
$root='build/mobile'
$cert=Join-Path $bt 'lib/apksigner.jar'
function Confirm-AndroidStep([string]$Label){if($LASTEXITCODE -ne 0){throw "$Label failed ($LASTEXITCODE)"}}
if(!$Store -or (!$StorePassword -and !$env:TIMBRE_STORE_PASS)){throw 'Set TIMBRE_STORE and TIMBRE_STORE_PASS to sign the APK.'}
foreach($folder in 'assets','res/drawable','res/values'){New-Item -Path "$root/$folder" -ItemType Directory -Force|Out-Null}
$run=Join-Path $root ([guid]::NewGuid().ToString('N'))
foreach($folder in 'classes','dex','generated'){New-Item -Path "$run/$folder" -ItemType Directory -Force|Out-Null}
Copy-Item -LiteralPath android/res/values/styles.xml -Destination "$root/res/values/styles.xml"
Copy-Item -LiteralPath android/res/drawable/status.xml -Destination "$root/res/drawable/status.xml"
Copy-Item -LiteralPath src/icon.png -Destination "$root/res/drawable/icon.png"
$zxing='build/core.jar'
if(!(Test-Path -LiteralPath $zxing)){
 & $Runtime -e "fetch('https://repo.maven.apache.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar').then(async r=>{if(!r.ok)throw Error('ZXing');require('fs').writeFileSync('build/core.jar',Buffer.from(await r.arrayBuffer()))})"
 Confirm-AndroidStep 'Download ZXing'
}
if((Get-FileHash -LiteralPath $zxing).Hash -ne '8D8064C1636FDAEF7189DD9055C7D59950A8940A12F2293956446EC3C109FD82'){throw 'Unexpected ZXing SHA256'}
if($Prebuilt){& $Runtime dev/build.cjs --prebuilt --android}else{& $Runtime dev/build.cjs --android}
Confirm-AndroidStep 'Renderer'
& "$bt/aapt2.exe" compile --dir "$root/res" -o "$run/resources.zip"
Confirm-AndroidStep 'Resource compilation'
& "$bt/aapt2.exe" link -I $platform --manifest android/AndroidManifest.xml --java "$run/generated" -A "$root/assets" -o "$run/resources.apk" "$run/resources.zip"
Confirm-AndroidStep 'Link resources'
$sources=Get-ChildItem android/src,"$run/generated" -Recurse -File -Filter '*.java'|ForEach-Object FullName
& javac -encoding UTF-8 --release 11 -classpath "$platform;$zxing" -d "$run/classes" $sources
Confirm-AndroidStep 'Java'
& jar cf "$run/player.jar" -C "$run/classes" .
Confirm-AndroidStep 'Classes'
& java -cp "$bt/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 29 --lib $platform --output "$run/dex" "$run/player.jar" $zxing
Confirm-AndroidStep 'DEX'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$apk=[IO.Compression.ZipFile]::Open((Resolve-Path "$run/resources.apk").Path,[IO.Compression.ZipArchiveMode]::Update)
try{[void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk,(Resolve-Path "$run/dex/classes.dex").Path,'classes.dex',[IO.Compression.CompressionLevel]::NoCompression)}finally{$apk.Dispose()}
& "$bt/zipalign.exe" -f 4 "$run/resources.apk" "$run/aligned.apk"
Confirm-AndroidStep 'Alignment'
$manifest=[xml](Get-Content -LiteralPath android/AndroidManifest.xml -Raw -Encoding UTF8)
$version=$manifest.DocumentElement.GetAttribute('versionName','http://schemas.android.com/apk/res/android')
if($version -notmatch '^\d+\.\d+\.\d+$'){throw 'Missing Android version name'}
$file="dist/Timbre-$version-Android.apk"
if($ExpectedSigner){
 $name=$manifest.DocumentElement.GetAttribute('package')
 $code=$manifest.DocumentElement.GetAttribute('versionCode','http://schemas.android.com/apk/res/android')
 $expected="package: name='$name' versionCode='$code' versionName='$version'"
 $badging=& "$bt/aapt2.exe" dump badging "$run/aligned.apk"
 Confirm-AndroidStep 'Read APK identity'
 if(!($badging | Where-Object { $_.StartsWith($expected) })){throw 'Packaged application ID or version does not match the manifest.'}
 $previous=Join-Path (Get-Location).Path 'dist/Timbre-1.3.0-Android.apk'
 if(Test-Path -LiteralPath $previous -PathType Leaf){
  $oldReport=& java -jar $cert verify --print-certs $previous
  Confirm-AndroidStep 'Verify previous release'
  if(($oldReport -join "`n") -notmatch ("certificate SHA-256 digest: "+[regex]::Escape($ExpectedSigner)+"\b")){
   throw 'The previous release and the expected certificate differ.'
  }
 }
}
$oldSecret=$env:TIMBRE_STORE_PASS
try{
 if($StorePassword){$env:TIMBRE_STORE_PASS=[Net.NetworkCredential]::new('',$StorePassword).Password}
 & java -jar $cert sign --ks $Store --ks-key-alias $Alias --ks-pass env:TIMBRE_STORE_PASS --out "$run/signed.apk" "$run/aligned.apk"
 Confirm-AndroidStep 'Signing'
}finally{$env:TIMBRE_STORE_PASS=$oldSecret}
$report=& java -jar $cert verify --verbose --print-certs "$run/signed.apk"
Confirm-AndroidStep 'Verify APK'
$report
if($ExpectedSigner -and (($report -join "`n") -notmatch ("certificate SHA-256 digest: "+[regex]::Escape($ExpectedSigner)+"\b"))){
 throw 'Signing certificate differs from the installed release.'
}
Copy-Item -LiteralPath "$run/signed.apk" -Destination $file -Force
Get-FileHash -LiteralPath $file -Algorithm SHA256
