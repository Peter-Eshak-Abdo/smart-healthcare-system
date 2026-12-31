# Opens the book in Microsoft Word, fills the contents and lists, saves it and writes the PDF beside it.
$ErrorActionPreference = 'Stop'
$docx = (Resolve-Path "$PSScriptRoot/../../docs/Smart-Healthcare-System-Documentation.docx").Path
$pdf = [IO.Path]::ChangeExtension($docx, '.pdf')
$word = New-Object -ComObject Word.Application
try {
  $word.Visible = $false
  $word.DisplayAlerts = 0
  # A file that was just written can still be held by the virus scanner; Word would then open it read-only.
  foreach ($try in 1..30) {
    try { [IO.File]::Open($docx, 'Open', 'ReadWrite', 'None').Close(); break } catch { Start-Sleep 1 }
  }
  $doc = $word.Documents.Open($docx, $false, $false)
  if ($doc.ReadOnly) { throw 'The book is open in another program. Close it and run this again.' }
  # Twice: the first pass changes the number of pages in front, the second one corrects the page numbers.
  foreach ($pass in 1, 2) {
    $doc.Repaginate()
    foreach ($t in $doc.TablesOfContents) { $t.Update() | Out-Null }
    foreach ($t in $doc.TablesOfFigures) { $t.Update() | Out-Null }
  }
  $doc.EmbedTrueTypeFonts = $true
  $doc.SaveSubsetFonts = $true
  $doc.Save()
  $doc.ExportAsFixedFormat($pdf, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1, $true, $true, $true) # the last one: PDF/A, every font inside
  "pages: " + $doc.ComputeStatistics(2)
  "words: " + $doc.ComputeStatistics(0)
  $doc.Close($false)
} catch {
  "FAILED: 0x{0:X8} {1} (line {2})" -f $_.Exception.HResult, $_.Exception.Message, $_.InvocationInfo.ScriptLineNumber
  exit 1
} finally {
  $word.Quit([ref]0) # 0: never save a half-finished file
  [Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
