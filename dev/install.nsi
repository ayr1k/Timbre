Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
SetDatablockOptimize on
ManifestDPIAware true
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
!include "Win\COM.nsh"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\Timbre"
!define APPDIR "$LOCALAPPDATA\Programs\Timbre"
Name "Timbre"
Caption "Timbre @@VERSION@@"
OutFile "..\dist\@@OUTPUT@@"
InstallDir "${APPDIR}"
BrandingText "Timbre   /   Windows x64"
VIProductVersion "@@VERSION@@.0"
VIAddVersionKey "ProductName" "Timbre"
VIAddVersionKey "ProductVersion" "@@VERSION@@"
VIAddVersionKey "FileVersion" "@@VERSION@@.0"
VIAddVersionKey "CompanyName" "Timbre"
VIAddVersionKey "FileDescription" "Timbre Setup"
VIAddVersionKey "LegalCopyright" "Timbre 2026"
Var Stage
Var Backup
Var Owned

!define MUI_ICON "..\src\timbre.ico"
!define MUI_UNICON "..\src\timbre.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "Timbre-wizard.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH FitControl
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "Timbre-wizard.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP_STRETCH FitControl
!define MUI_WELCOMEPAGE_TITLE "安装 Timbre @@VERSION@@"
!define MUI_WELCOMEPAGE_TEXT "仅为当前用户安装，完成后可从开始菜单打开。$\r$\n$\r$\n如已打开旧版，请先退出。曲库、歌单和耳机档案都会保留。$\r$\n$\r$\n安装位置$\r$\n$INSTDIR"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeShow
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Timbre 已安装"
!define MUI_FINISHPAGE_TEXT "关闭窗口后，音乐会继续播放。$\r$\n$\r$\n单击托盘图标可恢复窗口。要结束播放并退出，请右键选择「退出 Timbre」。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Timbre.exe"
!define MUI_FINISHPAGE_RUN_TEXT "打开 Timbre"
!define MUI_FINISHPAGE_SHOWREADME "DesktopLink"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION DesktopLink
!define MUI_FINISHPAGE_SHOWREADME_TEXT "创建桌面快捷方式"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "即将卸载 Timbre。$\r$\n你的音乐、歌单、耳机档案和本地设置会保留。"
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
SetFont /LANG=2052 "Microsoft YaHei UI" 9

Function WelcomeShow
 GetDlgItem $0 $HWNDPARENT 1
 SendMessage $0 ${WM_SETTEXT} 0 "STR:安装"
FunctionEnd
Function .onInit
 SetRegView 64
 SetShellVarContext current
 StrCpy $INSTDIR "${APPDIR}"
 ${IfNot} ${RunningX64}
  MessageBox MB_ICONSTOP|MB_OK "此版本需要 64 位 Windows。"
  Abort
 ${EndIf}
FunctionEnd
Function un.onInit
 SetRegView 64
 SetShellVarContext current
 ReadRegStr $0 HKCU "${ARP}" "InstallLocation"
 ${If} $INSTDIR != "${APPDIR}"
 ${OrIf} $0 != $INSTDIR
  MessageBox MB_ICONSTOP|MB_OK "未找到对应的 Timbre 安装记录。请从 Windows 设置中的「已安装的应用」卸载。"
  Abort
 ${EndIf}
FunctionEnd
Function DesktopLink
 IfFileExists "$DESKTOP\Timbre.lnk" done
 SetOutPath "$INSTDIR"
 CreateShortcut "$DESKTOP\Timbre.lnk" "$INSTDIR\Timbre.exe"
 done:
FunctionEnd

!macro CheckClosed
 retryClose:
 IfFileExists "$INSTDIR\Timbre.exe" 0 ready
 System::Call 'kernel32::CreateFileW(w "$INSTDIR\Timbre.exe",i 0x40000000,i 0,p 0,i 3,i 128,p 0)p.r0'
 ${If} $0 == -1
  MessageBox MB_ICONEXCLAMATION|MB_RETRYCANCEL "Timbre 的文件正被占用。请右键单击托盘图标，选择「退出 Timbre」，再点「重试」。" /SD IDCANCEL IDRETRY retryClose
  Abort
 ${EndIf}
 System::Call 'kernel32::CloseHandle(p r0)'
 ready:
!macroend
!macro Cleanup
@@REMOVE@@
 Delete "$Owned\Uninstall.exe"
 RMDir "$Owned"
!macroend

Section "Timbre"
 StrCpy $Backup ""
 IfFileExists "$INSTDIR\*.*" 0 checked
 ReadRegStr $0 HKCU "${ARP}" "InstallLocation"
 StrCmp $0 $INSTDIR 0 conflict
 IfFileExists "$INSTDIR\Uninstall.exe" checked conflict
 conflict:
 MessageBox MB_ICONSTOP|MB_OK "安装目录中已有其他文件，安装已取消。$\r$\n$INSTDIR" /SD IDOK
 Abort
 checked:
 !insertmacro CheckClosed
 ClearErrors
 CreateDirectory "$LOCALAPPDATA\Programs"
 GetTempFileName $Stage "$LOCALAPPDATA\Programs"
 IfErrors nospace
 Delete "$Stage"
 CreateDirectory "$Stage"
 IfErrors nospace
 SetOverwrite on
@@INSTALL@@
 WriteUninstaller "$Stage\Uninstall.exe"
 SetOutPath "$LOCALAPPDATA\Programs"
 IfErrors failed
 IfFileExists "$INSTDIR\*.*" 0 commit
 GetTempFileName $Backup "$LOCALAPPDATA\Programs"
 IfErrors failed
 Delete "$Backup"
 Rename "$INSTDIR" "$Backup"
 IfErrors failed
 commit:
 Rename "$Stage" "$INSTDIR"
 IfErrors rollback
 SetOutPath "$INSTDIR"
 WriteRegStr HKCU "${ARP}" "DisplayName" "Timbre"
 WriteRegStr HKCU "${ARP}" "DisplayVersion" "@@VERSION@@"
 WriteRegStr HKCU "${ARP}" "Publisher" "Timbre"
 WriteRegStr HKCU "${ARP}" "DisplayIcon" "$INSTDIR\Timbre.exe,0"
 WriteRegStr HKCU "${ARP}" "InstallLocation" "$INSTDIR"
 WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "${ARP}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
 WriteRegDWORD HKCU "${ARP}" "EstimatedSize" @@SIZE@@
 WriteRegDWORD HKCU "${ARP}" "NoModify" 1
 WriteRegDWORD HKCU "${ARP}" "NoRepair" 1
 IfFileExists "$SMPROGRAMS\Timbre.lnk" +2
 CreateShortcut "$SMPROGRAMS\Timbre.lnk" "$INSTDIR\Timbre.exe"
 StrCmp $Backup "" finished
 StrCpy $Owned "$Backup"
 ; Chromium can write an early-start log next to Timbre.exe before the profile opens.
 ; Keep it across upgrades without touching any unrelated files.
 IfFileExists "$Backup\debug.log" 0 +3
 IfFileExists "$INSTDIR\debug.log" +2
 Rename "$Backup\debug.log" "$INSTDIR\debug.log"
 !insertmacro Cleanup
 Goto finished
 rollback:
 StrCmp $Backup "" failed
 Rename "$Backup" "$INSTDIR"
 failed:
 SetOutPath "$LOCALAPPDATA\Programs"
 StrCpy $Owned "$Stage"
 !insertmacro Cleanup
 nospace:
 MessageBox MB_ICONSTOP|MB_OK "未能安装 Timbre。请检查磁盘空间并确认旧版已退出，然后重试。" /SD IDOK
 Abort
 finished:
SectionEnd

!macro RemoveOwnedLink Location
 ${If} ${FileExists} "${Location}"
  !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ""
  ${If} $0 P<> 0
   ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1)'
   ${If} $1 P<> 0
    ${IPersistFile::Load} $1 '("${Location}",0).r2'
    ${If} $2 = 0
     ${IShellLink::GetPath} $0 '(.r3,${NSIS_MAX_STRLEN},0,4).r2'
     ${If} $2 = 0
     ${AndIf} $3 == "$INSTDIR\Timbre.exe"
      Delete "${Location}"
     ${EndIf}
    ${EndIf}
    ${IUnknown::Release} $1 ""
   ${EndIf}
   ${IUnknown::Release} $0 ""
  ${EndIf}
 ${EndIf}
!macroend
Section "Uninstall"
 !insertmacro CheckClosed
 SetOutPath "$LOCALAPPDATA\Programs"
 ClearErrors
 Delete "$INSTDIR\Timbre.exe"
 IfErrors blocked
 ClearErrors
 !insertmacro RemoveOwnedLink "$SMPROGRAMS\Timbre.lnk"
 !insertmacro RemoveOwnedLink "$DESKTOP\Timbre.lnk"
 DeleteRegKey HKCU "${ARP}"
 StrCpy $Owned "$INSTDIR"
 !insertmacro Cleanup
 Goto done
 blocked:
 MessageBox MB_ICONSTOP|MB_OK "无法移除 Timbre。请退出应用后重试。" /SD IDOK
 Abort
 done:
SectionEnd
