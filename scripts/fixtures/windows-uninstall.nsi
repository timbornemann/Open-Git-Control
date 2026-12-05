; Standalone wizard fixture. No Windows installation, production registry key
; or Start Menu shortcut is created. All payloads come from the test directory.
Unicode true
RequestExecutionLevel user
SilentInstall silent
Name "Uninstall test"
OutFile "${PROJECT_DIR}\factory.exe"
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "UAC.nsh"
!include "StdUtils.nsh"
!include "${PROJECT_DIR}\flags.nsh"
!define BUILD_UNINSTALLER
!define UNINSTALL_FILENAME "fixture-uninstall.exe"
!define INSTALL_REGISTRY_KEY "Software\ogc-uninstall-fixture-unused"
!include "${HOOK}"
!insertmacro customUnWelcomePage
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro customHeader
AutoCloseWindow true

Section
  SetOutPath "${PROJECT_DIR}\program"
  WriteUninstaller "${PROJECT_DIR}\program\${UNINSTALL_FILENAME}"
SectionEnd

Function un.onInit
  StrCpy $INSTDIR "${PROJECT_DIR}\program"
  !insertmacro customUnInit
FunctionEnd

Section "Uninstall"
  !insertmacro ogcRemoveApplication
  FileOpen $0 "${PROJECT_DIR}\finished" w
  FileClose $0
SectionEnd
