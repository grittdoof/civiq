import LearnMore from "./LearnMore";

// Annotation de l'option « Éligible au taux bonifié du FCTVA ».
// Source : loi de finances pour 2027, art. 107 (L.1615-6 CGCT). La liste des
// comptes est renvoyée à un arrêté : à compléter ici dès sa parution.
export default function FctvaBonifieAide() {
  return (
    <>
      <p className="civiq-field-hint">
        Pour la voirie, la transition écologique et certains travaux dans les écoles. Dans le doute, ne cochez pas.
      </p>
      <LearnMore label="Mon projet est-il concerné ?">
        <p><strong>Oui, en principe</strong></p>
        <ul>
          <li>Aménagement de la voirie</li>
          <li>Transition écologique (par exemple : plantations d&apos;arbres)</li>
          <li>Certaines dépenses des bâtiments scolaires et des services d&apos;incendie et de secours (SDIS)</li>
        </ul>
        <p><strong>Non, en principe</strong></p>
        <ul>
          <li>Mairie et bâtiments administratifs</li>
          <li>Équipements sportifs et culturels</li>
          <li>Zones d&apos;activité, et tout autre investissement</li>
        </ul>
        <p>
          Recevoir une subvention, même du Fonds vert, ne suffit pas : c&apos;est la nature de la dépense qui compte. La liste
          exacte est fixée par arrêté : faites confirmer par votre secrétaire de mairie ou la trésorerie.
        </p>
      </LearnMore>
    </>
  );
}
