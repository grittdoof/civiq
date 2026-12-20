// Normalisation des numéros pour Twilio, qui n'accepte que le format
// international E.164 (+33612345678). L'écran des préférences annonce
// « Numéro français accepté aussi (06…) » : on convertit donc ici.
//
// Renvoie null si le numéro n'est pas exploitable.
export function versE164(saisie: string | null | undefined): string | null {
  if (!saisie) return null;
  let n = saisie.trim().replace(/[\s.\-()/]/g, "");
  if (n.startsWith("00")) n = "+" + n.slice(2);
  // Numéro national français : 0 + 9 chiffres
  if (/^0[1-9]\d{8}$/.test(n)) n = "+33" + n.slice(1);
  // +33 suivi par erreur du 0 national : +330612345678
  if (/^\+330[1-9]\d{8}$/.test(n)) n = "+33" + n.slice(4);
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
}
