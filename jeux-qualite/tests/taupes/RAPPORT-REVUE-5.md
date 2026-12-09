# Les Taupes — corrections après la revue n° 5 (départ : 8f64860)

Les mesures d'écran (E1, E2, E3) sont dans `../ecrans/RAPPORT-REVUE-5.md`. Ni la géométrie des niveaux, ni les quotas,
ni les règles ne sont touchés ; `tout.js` (les douze bancs d'avant) reste vert après chaque commit.

## E4 — palette mal placée après une rotation, temps gelé

Banc : `e4-rotation.js` (17 contrôles), ajouté à `tout.js`.

**Avant (8f64860), exécuté.** Palette ouverte en attente d'un choix, puis la fenêtre change de taille : 9 échecs, dont

    ECHEC apres rotation, la visee est fermee (visee={"x":70,"y":115,"aCible":true,"gele":true}, palette=true, voile=true)
    ECHEC apres rotation, le temps n'est plus gele par la visee (gel={"pause":false,"visee":true,"clavier":false,"finie":false,"boucle":true})
    ECHEC apres rotation, le jeu avance tout seul
    ECHEC fenetre reduite a 700 × 500 : visee fermee, temps degele (palette=true, rect {"g":138,"d":415,"h":402,"b":560})

La dernière ligne montre la palette hors de l'écran (bas à 560 px dans une fenêtre de 500 px de haut). Le gel, lui,
n'est pas un effet de la rotation : il dure tant que la palette attend, c'est voulu ; ce qui manquait est la fermeture.

**Changé.** Deux écouteurs, `resize` et `orientationchange`, appellent `fermerViseeSiEcranChange()` : si une visée est
ouverte, la capture du doigt est relâchée et `fermerVisee(null)` est appelée. Aucun métier n'est donné, le voile tombe,
`geleParVisee` repasse à faux. Une pause voulue par le joueur est gardée (contrôlé).

**Après, exécuté.** 17/17 : au doigt (palette en attente, puis doigt encore posé), à la souris, sur l'événement
`orientationchange` seul, en pause, et sans visée ouverte (rien ne change).

**Limites.** La rotation est simulée par un changement de taille de la fenêtre de Chromium (`setViewportSize`) et par
l'envoi de l'événement `orientationchange` ; pas d'appareil réel. Sur téléphone, `resize` part aussi quand la barre
d'adresse se replie : la palette se ferme alors, sans coût pour le joueur (aucun métier dépensé), il la rouvre d'un appui.
