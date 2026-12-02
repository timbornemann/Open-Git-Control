!macro customInstall
  CreateShortCut "$SMPROGRAMS\Open-Git-Control Recovery (installed).lnk" "$INSTDIR\Open-Git-Control-Recovery.exe" '--installation "$INSTDIR"' "$INSTDIR\Open-Git-Control-Recovery.exe" 0
  System::Call 'shell32::SHSetLocalizedName(w "$SMPROGRAMS\Open-Git-Control Recovery (installed).lnk", w "$INSTDIR\Open-Git-Control-Recovery.exe", i 602)'
!macroend

!macro customUnInstall
  ; This shortcut belongs to the installed copy. The retained recovery copy
  ; maintains its own shortcut and is deliberately not removed on downgrade.
  System::Call 'shell32::SHRemoveLocalizedName(w "$SMPROGRAMS\Open-Git-Control Recovery (installed).lnk")'
  Delete "$SMPROGRAMS\Open-Git-Control Recovery (installed).lnk"
!macroend
