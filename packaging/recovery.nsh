!macro customInstall
  CreateShortCut "$SMPROGRAMS\Open-Git-Control Recovery (installed).lnk" "$INSTDIR\Open-Git-Control-Recovery.exe" '--installation "$INSTDIR"' "$INSTDIR\Open-Git-Control-Recovery.exe" 0
  System::Call 'shell32::SHSetLocalizedName(w "$SMPROGRAMS\Open-Git-Control Recovery (installed).lnk", w "$INSTDIR\Open-Git-Control-Recovery.exe", i 602)'
!macroend

!ifndef BUILD_UNINSTALLER
  ; Setup can inherit the application's working directory. Release it before
  ; older uninstallers try to remove the directory during an upgrade.
  !macro customInit
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
  !macroend

  ; Upgrades can invoke an older uninstaller whose --delete-app-data switch
  ; recursively erases the entire profile, including Git bundles.
  !undef isDeleteAppData
  !define isDeleteAppData '0 == 1'
!else
!ifdef DELETE_APP_DATA_ON_UNINSTALL
  !error "Use Open-Git-Control's scoped cleanup; recursive removal also deletes repository backups."
!endif
!include "nsDialogs.nsh"
!include "${BUILD_RESOURCES_DIR}\uninstall-messages.nsh"
!define OGC_CLEANUP "$PLUGINSDIR\ogc-cleanup"

Var ogcKeepData
Var ogcCheckbox

!macro customUnWelcomePage
  !insertmacro MUI_UNPAGE_WELCOME
  UninstPage custom un.OgcShowDataChoice un.OgcReadDataChoice
!macroend

!macro customHeader
Function un.OgcShowDataChoice
  ${If} ${UAC_IsInnerInstance}
  ${OrIf} $ogcKeepData == "forced"
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "$(ogc_title)" ""
  nsDialogs::Create 1018
  Pop $0
  StrCmp $0 error 0 +2
  Abort
  ${NSD_CreateLabel} 0 0 100% 44u "$(ogc_description)"
  Pop $0
  ${NSD_CreateCheckbox} 0 50u 100% 22u "$(ogc_keep)"
  Pop $ogcCheckbox
  ${NSD_SetState} $ogcCheckbox $ogcKeepData
  nsDialogs::Show
FunctionEnd

Function un.OgcReadDataChoice
  ${NSD_GetState} $ogcCheckbox $ogcKeepData
FunctionEnd
!insertmacro ogcUserDataFunction
!macroend

!macro customUnInit
  StrCpy $ogcKeepData ${BST_UNCHECKED}
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/KEEP_APP_DATA" $R1
  ${IfNot} ${Errors}
  ${OrIf} ${isUpdated}
    StrCpy $ogcKeepData "forced"
  ${EndIf}
  ; Both registered installations use the same per-user data.
  ReadRegStr $0 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $1 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $0 != ""
  ${AndIf} $1 != ""
  ${AndIf} $0 != $1
    StrCpy $ogcKeepData "forced"
  ${EndIf}

  ; electron-builder handles this legacy switch with an unconditional recursive
  ; removal of AppData. Re-enter with equivalent safe options before its section.
  ClearErrors
  ${GetOptions} $R0 "--delete-app-data" $R1
  ${IfNot} ${Errors}
    StrCpy $1 ""
    ${If} ${Silent}
      StrCpy $1 "/S"
    ${EndIf}
    ${If} $ogcKeepData == "forced"
      StrCpy $1 "$1 /KEEP_APP_DATA"
    ${EndIf}
    ${If} ${isUpdated}
      StrCpy $1 "$1 --updated"
    ${EndIf}
    ${If} ${isKeepShortcuts}
      StrCpy $1 "$1 --keep-shortcuts"
    ${EndIf}
    ${If} ${isForAllUsers}
      StrCpy $1 "$1 /allusers"
    ${ElseIf} ${isForCurrentUser}
      StrCpy $1 "$1 /currentuser"
    ${EndIf}
    StrCpy $0 1
    ClearErrors
    ExecWait '"$EXEPATH" $1 _?=$INSTDIR' $0
    IfErrors 0 +2
    StrCpy $0 1
    SetErrorLevel $0
    Quit
  ${EndIf}
!macroend

!macro ogcExtractCleanup
  InitPluginsDir
  ; Keep the CLR compiler away from NSIS's native plug-in named System.dll.
  SetOutPath "${OGC_CLEANUP}"
  File "${PROJECT_DIR}\packaging\windows\uninstall.ps1"
  File "${PROJECT_DIR}\packaging\windows\UninstallDirectory.cs"
!macroend

!macro ogcUserDataFunction
Function un.OgcCleanUserData
  ; The outer process owns the choice and the calling user's known folders.
  StrCpy $0 0
  ${If} $ogcKeepData == ${BST_UNCHECKED}
    !insertmacro ogcExtractCleanup
    nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${OGC_CLEANUP}\uninstall.ps1" -Mode Data'
    Pop $0
  ${EndIf}
FunctionEnd
!macroend

!macro ogcRequireSuccess
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONSTOP "$(ogc_failure)" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
!macroend

!macro ogcCleanProgram ACTION
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${OGC_CLEANUP}\uninstall.ps1" -Mode ${ACTION} -InstallDirectory "$INSTDIR" -UninstallerName "${UNINSTALL_FILENAME}" -RunningUninstaller "$EXEPATH"'
  Pop $0
  !insertmacro ogcRequireSuccess
!macroend

!macro ogcRemoveApplication
  !insertmacro ogcExtractCleanup
  File "${BUILD_RESOURCES_DIR}\uninstall-files.json"
  !insertmacro ogcCleanProgram Program
  ${If} ${UAC_IsInnerInstance}
    !insertmacro UAC_AsUser_Call Function un.OgcCleanUserData ${UAC_SYNCREGISTERS}
  ${Else}
    Call un.OgcCleanUserData
  ${EndIf}
  !insertmacro ogcRequireSuccess
  !insertmacro ogcCleanProgram Finish
!macroend

!macro customRemoveFiles
  !insertmacro ogcRemoveApplication
  System::Call 'shell32::SHRemoveLocalizedName(w "$SMPROGRAMS\Open-Git-Control Recovery (installed).lnk")'
  Delete "$SMPROGRAMS\Open-Git-Control Recovery (installed).lnk"
!macroend
!endif
