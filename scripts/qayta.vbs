' Bog'cha: to'xtatib, qayta ishga tushiradi — oynasiz va brauzer ochmasdan.
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
dir = fs.GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & dir & "\toxtatish.ps1""", 0, True
sh.Run "wscript """ & dir & "\yashirin.vbs""", 0, False
