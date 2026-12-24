!macro customInstall
  ; Force Windows Shell / Desktop / Start Menu to refresh icon cache immediately after install
  System::Call 'shell32.dll::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
