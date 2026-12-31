# Opens the book in Microsoft Word, fills the contents and lists, saves it and writes the PDF beside it.
$ErrorActionPreference = 'Stop'
$docx = (Resolve-Path "$PSScriptRoot/../../docs/Smart-Healthcare-System-Documentation.docx").Path
$pdf = [IO.Path]::ChangeExtension($docx, '.pdf')
$word = New-Object -ComObject Word.Application
try {
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $doc = $word.Documents.Open($docx, $false, $false)
  # Twice: the first pass changes the number of pages in front, the second one corrects the page numbers.
  foreach ($pass in 1, 2) {
    $doc.Repaginate()
    foreach ($t in $doc.TablesOfContents) { $t.Update() | Out-Null }
    foreach ($t in $doc.TablesOfFigures) { $t.Update() | Out-Null }
  }
  $doc.EmbedTrueTypeFonts = $true
  $doc.SaveSubsetFonts = $true
  $doc.Save()
  $doc.ExportAsFixedFormat($pdf, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1)
  "pages: " + $doc.ComputeStatistics(2)
  "words: " + $doc.ComputeStatistics(0)
  $doc.Close($false)
} finally {
  $word.Quit()
  [Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
