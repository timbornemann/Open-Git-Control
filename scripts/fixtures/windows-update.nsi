; Simulate the old uninstaller's last, non-recursive removal in a test folder.
Unicode true
RequestExecutionLevel user
SilentInstall silent
Name "Update directory test"
OutFile "${PROJECT_DIR}\update.exe"
!define isDeleteAppData '0 == 1'
!include "${HOOK}"

Function .onInit
  StrCpy $INSTDIR "${PROJECT_DIR}\program"
  SetOutPath "$INSTDIR"
  !ifmacrodef customInit
    !insertmacro customInit
  !endif
FunctionEnd

Section
  RMDir "$INSTDIR"
SectionEnd
