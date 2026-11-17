// German quickstart. Static copy only; image names and captions go through esc().
import { esc } from './core/html';

/** Desktop Chrome in this environment, 2026-11-17. A flat grid, binary STL. Estimates. */
export const QS_LIMITS = {
  t100: '100 000 Dreiecke, etwa 5 MB: Import 0,5 s, Antasten sofort, Ebenen-Fit 0,6 s',
  t500: '500 000 Dreiecke, etwa 25 MB: Import 1 s, Ebenen-Fit 2,5 s',
  t1m: '1 Million Dreiecke, etwa 50 MB: Ebenen-Fit 5 s',
  t2m: '2 Millionen Dreiecke, etwa 100 MB: Import 3 s, Ebenen-Fit 9 s',
  hardMB: '512',
  hardTris: '10,7 Millionen',
  compressedMB: '200',
  recommend: '500 000 Dreiecke (etwa 25 MB)',
  mobileNote: 'ein Viertel bis die Hälfte',
};

const fig = (file: string, alt: string) =>
  `<figure class="doc-fig wide"><img src="docs/${esc(file)}" alt="${esc(alt)}" loading="lazy" onerror="this.parentElement.remove()"><figcaption>${esc(alt)}</figcaption></figure>`;

export function quickstartHtml(first: boolean): string {
  const L = QS_LIMITS;
  return `<nav class="qs-nav">
    <a href="#qs-1">1 Überblick</a><a href="#qs-2">2 Import</a><a href="#qs-3">3 Merkmale</a>
    <a href="#qs-4">4 Konstruieren</a><a href="#qs-5">5 Abstand/Winkel</a><a href="#qs-6">6 Ansicht</a>
    <a href="#qs-7">7 Toleranzen</a><a href="#qs-8">8 Grenzen</a>
  </nav>
  ${first ? `<p class="note">Dies ist ein leeres Projekt. Die Anleitung lässt sich jederzeit unter <b>Quickstart</b> wieder öffnen.</p>
    <p><label><input type="checkbox" id="qs-nomore" checked> Nicht automatisch wieder zeigen</label></p>` : ''}
  <h3 id="qs-1">1. Überblick</h3>
  <p>MessWerk 3D misst ein gescanntes Polygonmodell im Browser: Flächen und Geometrieelemente, daraus konstruierte Elemente, Abstände und Winkel, Toleranzen. Alles bleibt auf diesem Rechner. Es wird nichts hochgeladen.</p>
  ${fig('qs-ueberblick.webp', 'Aufbau: Band oben, Baum links, 3D-Ansicht in der Mitte, Eigenschaften unten')}
  <ol>
    <li><b>Band</b> oben: Import, Merkmalart, Abstand, Ansicht, Hilfe.</li>
    <li><b>Baum</b> links: Datenobjekt, Merkmale, Prüfmerkmale, Koordinatensysteme.</li>
    <li><b>3D-Ansicht</b>: das Netz. Links ziehen dreht, Mausrad zoomt, mittlere Taste verschiebt. Der Würfel springt auf eine Standardansicht.</li>
    <li><b>Eigenschaften</b> und die Leiste unten zeigen das gewählte Merkmal, die Punktzahl und ✓ zum Erzeugen.</li>
  </ol>
  <h3 id="qs-2">2. Datenobjekt importieren</h3>
  ${fig('qs-import.webp', 'Beispielteil laden oder eine eigene STL-Datei importieren')}
  <ol>
    <li><b>Start › Import</b> öffnet eine STL-, PLY- oder OBJ-Datei (auch gzip). Die Einheit (mm, cm, m, Zoll) wird vorgeschlagen.</li>
    <li><b>Start › Load sample</b> lädt ein mitgeliefertes Beispiel: Formabweichung oder die Multi-Feature-Platte. Die dritte Karte ist ein CAD-Flächenmodell; CAD-Bezüge gehören nicht in diese Anleitung.</li>
    <li>Das Netz erscheint als Datenobjekt im Baum. Ein Projekt speichert Netz, Merkmale und Prüfmerkmale als .mw3d.</li>
  </ol>
  <h3 id="qs-3">3. Merkmale erzeugen</h3>
  ${fig('qs-merkmal.webp', 'Ebene per Klick; die verwendeten Punkte sind eingefärbt')}
  <ol>
    <li><b>Start › Features</b>: Ebene, Zylinder oder Kreis. Die Methode ist Click &amp; grow.</li>
    <li>Ein Klick auf die Fläche wählt die zusammenhängende Region. Weitere Stellen kommen mit Add region dazu.</li>
    <li>Orange bzw. die Merkmalfarbe zeigt die verwendeten Punkte. Unten stehen Punktzahl, Form und Standardabweichung.</li>
    <li><b>✓</b> erzeugt das Merkmal. Es steht danach im Baum.</li>
  </ol>
  <h3 id="qs-4">4. Merkmale konstruieren</h3>
  ${fig('qs-konstruktion.webp', 'Mittelpunkt aus zwei vorhandenen Ebenen')}
  <ol>
    <li>Merkmalart wählen, dann die Methode <b>Construction</b>.</li>
    <li>Die Konstruktion wählen, zum Beispiel Schnitt Ebene∩Linie, Schnitt zweier Ebenen oder Midpoint of 2 features.</li>
    <li>Die Eltern im Baum oder in der Ansicht anklicken. Die Vorschau folgt sofort.</li>
    <li><b>✓</b> übernimmt sie. Ändert sich ein Elternelement, wird die Konstruktion neu berechnet.</li>
  </ol>
  <h3 id="qs-5">5. Abstände und Winkel</h3>
  ${fig('qs-abstand.webp', 'Abstand zwischen zwei Merkmalen mit Maßzahl in der Ansicht')}
  <ol>
    <li><b>Start › Distance</b> oder <b>Angle</b>.</li>
    <li>Die beiden Merkmale nacheinander anklicken. Die Maßzahl erscheint in der Ansicht.</li>
    <li>Im Dialog die Komponente wählen (3D, X, Y, Z) und bei einem Winkel die Art (spitz, 180−x, 360−x).</li>
    <li><b>✓</b> legt das Merkmal an. Ein Prüfmerkmal dazu trägt Nennwert und Toleranz; die Maßzahl in der Ansicht zeigt denselben Wert.</li>
  </ol>
  <h3 id="qs-6">6. Ansichtseinstellungen</h3>
  ${fig('qs-ansicht.webp', 'Ansichtsmenü mit Rückseiten ausblenden, Schnittebene und Schnittbox')}
  <ol>
    <li>Der <b>Würfel</b> und <b>Ansicht</b> im Band setzen Iso, oben, vorn und die übrigen Richtungen. ⌖ zentriert die Auswahl.</li>
    <li><b>⚙</b> an der Ansicht: Transparenz des Datenobjekts und des CAD-Modells.</li>
    <li><b>Rückseiten ausblenden</b> blendet Dreiecke aus, deren Rückseite zur Kamera zeigt. Ein von innen aufgenommener Raum wird von außen sichtbar. Standard ist aus. Nur das Scan-Netz.</li>
    <li><b>Schnittebene</b> (X, Y, Z oder Blick, Schieber, Seite tauschen) und <b>Schnittbox</b> (sechs Seiten) schneiden Scan und CAD-Modell. <b>Schnitt aus</b> und <b>Zurücksetzen</b> heben den Schnitt auf. Er gilt nur für diese Ansicht und wird nicht ins Messergebnis geschrieben.</li>
    <li>Ein Klick trifft nur noch die Fläche, die tatsächlich zu sehen ist.</li>
  </ol>
  <h3 id="qs-7">7. Toleranzen</h3>
  ${fig('qs-toleranz.webp', 'Prüfmerkmal mit Nennwert, Abmaßen und Status IO oder NIO')}
  <ol>
    <li>Merkmal im Baum wählen. Im Dialog ein Prüfmerkmal hinzufügen, zum Beispiel Form, Durchmesser oder Abstand.</li>
    <li><b>Nominal</b> ist der Sollwert. <b>Tol+</b> und <b>Tol−</b> sind die Abmaße. Bei Form gilt eine Zone von 0 bis t.</li>
    <li>Der Status ist <b>IO</b> (innerhalb) oder <b>NIO</b> (außerhalb), in der Tabelle und am Merkmal farblich markiert.</li>
    <li>Unter Optionen können Allgemeintoleranzen nach ISO 2768 / ISO 286 zugeschaltet werden. Sonst werden die Werte von Hand eingetragen.</li>
  </ol>
  <h3 id="qs-8">8. Grenzen und Hinweise</h3>
  <p>Die App läuft vollständig lokal im Browser. Dateien verlassen den Rechner nicht.</p>
  <ul>
    <li><b>Flüssig</b>: ${esc(L.t100)}. Auch ${esc(L.t500)} bleibt gut benutzbar.</li>
    <li><b>Langsamer</b>, noch brauchbar: ${esc(L.t1m)}. ${esc(L.t2m)}. Das Antasten bleibt schnell; der Fit wird länger, weil sehr viele Punkte in die Ausgleichsrechnung gehen.</li>
    <li><b>Harte Grenze</b>: eine unkomprimierte STL, PLY oder OBJ über ${esc(L.hardMB)} MB wird abgewiesen (bei einer Binär-STL grob ${esc(L.hardTris)} Dreiecke). Eine gzip-Datei darf höchstens ${esc(L.compressedMB)} MB groß sein und nach dem Entpacken dieselben ${esc(L.hardMB)} MB nicht überschreiten.</li>
    <li><b>Empfohlenes Maximum</b>: ${esc(L.recommend)}. Darüber das Netz vorher ausdünnen.</li>
    <li><b>Telefon</b>: spürbar niedriger, etwa ${esc(L.mobileNote)} dieser Mengen. Große Scans am Desktop auswerten.</li>
  </ul>
  <p class="note">Diese Stufen sind Messungen in einem Desktop-Chrome auf einem typischen Rechner, keine Zusicherung für jedes Gerät. CAD-Referenzflächen (STEP/IGES) sind in dieser Anleitung nicht beschrieben.</p>`;
}
