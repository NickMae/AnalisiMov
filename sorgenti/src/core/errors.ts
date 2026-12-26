const M: Record<string, string> = {
  FORMATO_XLS: 'È un Excel nel vecchio formato .xls. Il lettore non lo gestisce ancora: segnalamelo e lo aggiungo.',
  FORMATO_HTML: "Il file ha l'estensione di Excel ma contiene una pagina web. Segnalamelo: serve un lettore diverso.",
  FORMATO_ALTRO: 'Il file non è un Excel .xlsx.',
  FILE_TROPPO_GRANDE: 'Il file è troppo grande.',
  FILE_DANNEGGIATO: 'Il file è danneggiato o incompleto.',
  NON_E_UN_EXCEL: 'Il file non contiene una cartella di lavoro Excel.',
  INTESA_COLONNE: 'Non trovo le colonne della "Lista Operazioni" di Intesa. Il formato potrebbe essere cambiato: crea il referto della struttura e inviamelo.',
  FINECO_COLONNE: 'Non trovo le colonne dei movimenti Fineco. Esporta in Excel la pagina Movimenti del conto.',
  FILE_FINECO: 'Questo è un file di Fineco: caricalo più sotto, nel conto Fineco giusto.',
  FILE_INTESA: 'Questo è un file di Intesa: caricalo in Movimenti Intesa.',
  FILE_VUOTO: 'Il file non contiene righe.',
  GIA_IMPORTATO: 'Questo file è già archiviato. Non è stato aggiunto di nuovo.',
  PASSWORD_CORTA: 'La password deve avere almeno 12 caratteri.',
  NON_E_UN_BACKUP: 'Il file scelto non è un backup di questa app.',
  BACKUP_PIU_RECENTE: "Il backup viene da una versione più recente. Aggiorna prima l'app.",
  PASSWORD_O_FILE: 'Password errata oppure file alterato. I tuoi dati non sono stati toccati.',
  BACKUP_INCOERENTE: 'Il contenuto del backup non torna. I tuoi dati non sono stati toccati.',
};
/** Solo codici noti: mai dettagli del file o dei dati. */
export const message = (e: unknown) => M[e instanceof Error ? e.message : ''] ?? 'Operazione non riuscita. I dati già salvati non sono cambiati.';
