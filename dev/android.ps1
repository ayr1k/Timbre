param([string]$Sdk=$env:ANDROID_HOME, [string]$Store=$env:TIMBRE_STORE, [string]$Alias="timbre", [switch]$Prebuilt)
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
if(!$Store -or !$env:TIMBRE_STORE_PASS){throw 'Set TIMBRE_STORE and TIMBRE_STORE_PASS to sign the APK.'}
foreach($folder in 'assets','res/drawable','res/values'){New-Item -Path "$root/$folder" -ItemType Directory -Force|Out-Null}
$run=Join-Path $root ([guid]::NewGuid().ToString('N'))
foreach($folder in 'classes','dex','generated'){New-Item -Path "$run/$folder" -ItemType Directory -Force|Out-Null}
Copy-Item -LiteralPath android/res/values/styles.xml -Destination "$root/res/values/styles.xml"
Copy-Item -LiteralPath android/res/drawable/status.xml -Destination "$root/res/drawable/status.xml"
Copy-Item -LiteralPath src/icon.png -Destination "$root/res/drawable/icon.png"
$zxing='build/core.jar'
if(!(Test-Path -LiteralPath $zxing)){
 node -e "fetch('https://repo.maven.apache.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar').then(async r=>{if(!r.ok)throw Error('ZXing');require('fs').writeFileSync('build/core.jar',Buffer.from(await r.arrayBuffer()))})"
 Confirm-AndroidStep 'Download ZXing'
}
if((Get-FileHash -LiteralPath $zxing).Hash -ne '8D8064C1636FDAEF7189DD9055C7D59950A8940A12F2293956446EC3C109FD82'){throw 'Unexpected ZXing SHA256'}
if($Prebuilt){node dev/build.cjs --prebuilt --android}else{node dev/build.cjs --android}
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
$apk=[IO.Compression.ZipFile]::Open((Resolve-Path "$run/resources.apk").Path,[IO.Compression.ZipArchiveMode]::Update)
try{[void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk,(Resolve-Path "$run/dex/classes.dex").Path,'classes.dex',[IO.Compression.CompressionLevel]::NoCompression)}finally{$apk.Dispose()}
& "$bt/zipalign.exe" -f 4 "$run/resources.apk" "$run/aligned.apk"
Confirm-AndroidStep 'Alignment'
$version=(Get-Content package.json -Raw|ConvertFrom-Json).version
$file="dist/Timbre-$version-Android.apk"
& java -jar $cert sign --ks $Store --ks-key-alias $Alias --ks-pass env:TIMBRE_STORE_PASS --out $file "$run/aligned.apk"
Confirm-AndroidStep 'Signing'
& java -jar $cert verify --verbose --print-certs $file
Confirm-AndroidStep 'Verify APK'
