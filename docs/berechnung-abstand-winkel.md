# Berechnung von Abstand und Winkel

Stand: MessWerk 3D, Version 2026.0.60. Dieses Blatt beschreibt, was der Code rechnet und wie die Bemaßung gezeichnet wird. Die Zahlen stehen in `src/core/dimpair.ts` (`measurePair`), `src/core/features.ts` (`computeDistance`, `measuredValue`) und `src/core/construct.ts` (Winkel `an-2`). Die Maßebene steht in `src/core/dimplane.ts`. Das freie Platzieren (vier Winkelsektoren, Herausziehen, die vier Griffe) steht in `src/core/dimplace.ts`. Abstände liegen in einer Hauptebene. Der Winkelbogen liegt in der Ebene senkrecht zur Schnittgeraden. Die Ziehrichtung wählt den Sektor; der Radius folgt dem Zeiger ohne Obergrenze. Der Scheitel bleibt stehen.

## Maßebene

Die Maßebene ist eine der drei Hauptebenen des **aktiven Koordinatensystems**:

| Ebene | Normale |
| --- | --- |
| XY | Z-Achse |
| XZ | Y-Achse |
| YZ | X-Achse |

Ohne aktives System sind das die Weltachsen.

Beim Anlegen wird die Ebene gewählt, deren Normale am stärksten in Blickrichtung zeigt: größtes `|Skalarprodukt(Blickrichtung, Normale)|`. Eine andere Ebene übernimmt nur, wenn sie um mindestens 0,08 führt (`PLANE_DOMINANCE`). Knapp an der Grenze bleibt die bisherige Ebene. Im Dialog lässt sich XY, XZ oder YZ direkt setzen. Nach dem Bestätigen liegt die Ebenennormale auf dem Merkmal (`dim.plane` bzw. `ang.plane`) und folgt der Ansicht nicht mehr.

Angeboten werden **3D** und nur die beiden Achsen, die in der Ebene liegen. Beispiel: Ebene XY → 3D, X, Y. Die Achse senkrecht zur Ebene gibt es nicht.

## Bezugspunkte der Zeichnung

Die Maßhilfslinien beginnen am Bezugspunkt des Merkmals:

- Ebene: Schwerpunkt (`center`, der Schwerpunkt der Ausgleichsebene)
- Kreis, Langloch, Kugel, Punkt: Mittelpunkt (`center`)
- Zylinder, Kegel, Linie: der Punkt auf der Achse, der dem anderen Merkmal am nächsten liegt. Beim zweiten Achsmerkmal ist das der Fuß des gemeinsamen Lots auf dieser Achse; sonst der Lotfuß vom Mittelpunkt des anderen Merkmals auf die Achse. Parallele Achsen nehmen den eigenen Mittelpunkt.

Diese Punkte werden in die Maßebene projiziert (längs der Ebenennormalen, Ebene durch den Mittelpunkt der gemessenen Strecke). Liegt der Bezugspunkt nicht in der Ebene, ist **nur** das Lot auf die Ebene gestrichelt. Die Maßhilfslinie in der Ebene ist ausgezogen und bleibt sichtbar. Kleine Punkte an den Bezugspunkten zeigen, wo am Merkmal gemessen wird.

Die Maßlinie liegt in der Ebene, parallel zur Messrichtung. Liegt die Messrichtung in der Ebene, hat die Linie die Länge des berechneten Werts (vorzeichenbehaftet). Liegt sie nicht in der Ebene, ist die Linie die Projektion der gemessenen Strecke; die Beschriftung zeigt weiter den berechneten Wert. Ziehen an einer Maßhilfslinie verlängert sie. Ziehen an der Maßlinie verschiebt sie ohne Grenze und kann sie über die Hilfslinien hinaus verlängern. Der Punkt auf der Maßlinie ist der Anker: er gleitet entlang der Linie, eine Führungslinie verbindet ihn mit der Beschriftungsbox, und die Box lässt sich frei setzen. Der Zahlenwert ohne Box bleibt auf der Maßlinie stehen, auch wenn die Box ausgeblendet ist. Der Wert ist eine Bildschirmbeschriftung und bleibt damit bildschirmparallel.

Echte Ebenen sind nie exakt parallel. Die Zeichnung teilt nicht durch den Winkel und kippt nicht in einen kurzen Verbinder: beide Bezugspunkte werden projiziert, die Maßlinie bleibt endlich.

## Punkt–Punkt

Kreis, Langloch, Kugel und Punkt verwenden den Mittelpunkt. Der 3D-Abstand ist der Betrag von `Mittelpunkt B − Mittelpunkt A`.

X, Y und Z sind die Beträge der Komponenten dieses Vektors im aktiven Koordinatensystem (`|D[0]|`, `|D[1]|`, `|D[2]|` nach Drehung in das System). Es wird nicht ein zweites Mal in die Maßebene projiziert: die angebotene Achse liegt bereits in der Ebene, ihre Komponente ist die Komponente des gemessenen Vektors.

## Punkt–Ebene

Der Punkt (Mittelpunkt von Punkt, Kugel, Kreis oder Langloch) wird senkrecht auf die Ebene gelotet. Der Abstand ist der Betrag dieses Lots. Die Maßhilfslinien sind ausgezogen, solange das Lot in der gewählten Maßebene liegt.

## Ebene–Ebene

Die Normalen gelten als parallel, wenn `|Skalarprodukt| > 1 − 1e−6`.

- Parallel: Abstand des Schwerpunkts der **zweiten** Ebene auf die **erste** Ebene. Bei parallelen Ebenen ist das derselbe Betrag wie umgekehrt. Gezeichnet wird mit Maßhilfslinien.
- Nicht parallel: es werden beide Abstände gebildet (Schwerpunkt B auf Ebene A und Schwerpunkt A auf Ebene B). Genommen wird der kleinere. Die Regel im Merkmal heißt deshalb „non-parallel planes — closest“.

Der Winkel zweier Ebenen ist der Winkel zwischen den Normalen (siehe unten), nicht eine Kante.

## Ebene–Zylinder, Ebene–Kreis

Ebene und Kreis oder Langloch: Lot vom Mittelpunkt auf die Ebene.

Ebene und Zylinder, Kegel oder Linie:

- Achse parallel zur Ebene (`|Skalarprodukt(Achse, Normal)| < 1e−3`): Abstand der Achse von der Ebene, mit Maßhilfslinien.
- Achse nicht parallel: Abstand des **Achs-Mittelpunkts** von der Ebene. Der Schnittpunkt der Achse mit der Ebene wäre 0 und wird nicht verwendet, damit ein vorhandener Mittelpunkt-zu-Ebene-Wert nicht zusammenfällt. Die Regel heißt „axis point to plane“.

Die Zeichnung setzt die Hilfslinie trotzdem am nächsten Achspunkt an (Lotfuß vom anderen Bezugspunkt auf die Achse), nicht zwingend am Achs-Mittelpunkt. Zahlenwert und Hilfslinien-Anfang können deshalb auseinanderliegen, wenn die Achse die Ebene schneidet.

## Achse–Achse

Kürzester Abstand der beiden Geraden (gemeinsames Lot).

- Fast parallel (`|Skalarprodukt der Richtungen| > 1 − 1e−6`): Abstand der parallelen Geraden. Der Fuß liegt auf der ersten Achse in ihrem Mittelpunkt, der zweite Punkt ist der dazu gehörende Punkt auf der zweiten Achse.
- Windschief: die beiden Fußpunkte des gemeinsamen Lots. Der Zahlenwert ist in beiden Fällen derselbe kürzeste Abstand.

## Winkel

Konstruktion `an-2`. Richtung einer Ebene ist ihre Normale, sonst die Achsrichtung (Linie, Langloch, Kreis, Zylinder, Kegel).

Der gespeicherte Winkel ist der spitze Winkel

`acos(min(1, |Skalarprodukt der Einheitsrichtungen|))` in Grad.

Ebene gegen Linie, Zylinder, Kegel, Kreis oder Langloch: `90° −` dieser Winkel (Winkel zwischen Linie und Ebene).

Daraus werden drei Prüfmerkmale, jedes mit eigenem Soll, Toleranz und Abweichung:

| Variante | Wert | Prüfmerkmal |
| --- | --- | --- |
| Spitz | x | Winkelwert |
| 180−x | 180 − x | Winkel 180 |
| 360−x | 360 − x | Winkel 360 |

Die Abweichung ist Ist minus Soll derselben Variante.

Der Scheitel ist fest. Ebene–Ebene: der Punkt auf der Schnittgeraden, der den beiden Schwerpunkten am nächsten liegt; der Bogen liegt in der Ebene senkrecht zu dieser Geraden. Ebene–Achse und Achse–Achse: der Schnittpunkt, oder der Mittelpunkt des gemeinsamen Lots, wenn sich die Geraden nicht treffen. Linien, Langlochachsen und Achsen von Kreis, Zylinder, Kegel und Torus folgen derselben Regel. Beide Schenkel sind Geraden durch den Scheitel, ausgezogen und sichtbar, und lassen sich über den Bogen hinaus verlängern. Fällt eine Richtung in der gewählten Ebene zusammen, wird die Ebene senkrecht zur Schnittgeraden genommen, damit kein Schenkel fehlt.

Die Bogenöffnung ist der angezeigte Winkel (x, 180−x oder 360−x), damit Symbol und Zahl zusammenpassen. Ziehen am Bogen setzt den Radius auf den Abstand des Zeigers vom Scheitel, ohne Obergrenze, und wählt den Sektor unter dem Zeiger: den gemessenen Winkel, den gegenüberliegenden Scheitelwinkel oder einen der beiden Nebenwinkel 180−x. Der Scheitel und die Ebene bleiben stehen; der Bogen springt nicht. 360−x bleibt, bis es selbst gewählt wird (Alt, Doppeltipp oder die Schaltfläche). Der Punkt auf dem Bogen ist der Anker der Führungslinie zur Beschriftungsbox. Der Zahlenwert ohne Box bleibt auf dem Bogen. Nach dem Drehen der Ansicht bleibt der Bogen an der Kante.

## Komponenten in der Maßebene

Die Maßlinie einer Achskomponente läuft längs dieser Achse des aktiven Systems. Liegt die Achse in der Maßebene, ist die Linienlänge der vorzeichenbehaftete Komponentenwert des gemessenen Vektors. Die Beschriftung zeigt den Betrag. Die andere Komponente in der Ebene steckt in den Maßhilfslinien, nicht in der Maßlinie.
