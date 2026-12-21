/**
 * Downloads a header-only UTF-8 BOM CSV template so the user can fill in their actual
 * JLPT N4 syllabus without any invented vocabulary inside the app.
 */
export function downloadCsvTemplate() {
  const header = 'lessonNumber,lessonName,description,word,kanji,reading,english,exampleSentence,exampleTranslation\n';
  const bom = '\uFEFF';
  const blob = new Blob([bom + header], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'n4-kotoba-template.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
