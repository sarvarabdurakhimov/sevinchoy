' Bog'cha: backend, bot va saytni oynasiz (yashirin) ishga tushiradi. Loglar: logs\
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
logs = root & "\logs"
If Not fso.FolderExists(logs) Then fso.CreateFolder(logs)
q = Chr(34)
py = q & root & "\backend\.venv\Scripts\python.exe" & q
manage = q & root & "\backend\manage.py" & q
nxt = q & root & "\frontend\node_modules\next\dist\bin\next" & q

Sub RunHidden(dir, cmd, logName)
  sh.CurrentDirectory = dir
  sh.Run "cmd /c " & q & cmd & " > " & q & logs & "\" & logName & q & " 2>&1" & q, 0, False
End Sub

RunHidden root & "\backend", py & " " & manage & " runserver 127.0.0.1:8000 --noreload", "backend.log"
RunHidden root & "\backend", py & " " & manage & " run_bot", "bot.log"
RunHidden root & "\frontend", "node " & nxt & " start -p 3000", "sayt.log"
' Internet (Telegram Mini App uchun) — tools\cloudflared.exe bo'lsa
If fso.FileExists(root & "\tools\cloudflared.exe") Then
  sh.Run "powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File " & q & root & "\scripts\tunnel.ps1" & q, 0, False
End If
