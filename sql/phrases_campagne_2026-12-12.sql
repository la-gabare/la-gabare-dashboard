-- Phrases d'accroche de la campagne, écrites par Claude le 2026-12-12 (5 variantes par fait relevé, réparties par domaine).
-- Requiert sql/campagne_phrase.sql. Ne touche que les domaines « à contacter » sans phrase ; rien n'est envoyé.
-- Appellation et commune ne sont citées que si elles sont sûres (pas de « à confirmer », « non vérifié », liste ou parenthèse).
with base as (
  select id,
    case
      when coalesce(trim(site), '') = '' then 'sans_site'
      when indices ~* 'inaccessible|non joignable' then 'inacc'
      when indices ~* 'http seulement|sans https|pas de https' then 'http'
      when indices ~* 'non adapté mobile|pas adapté mobile' then 'mob'
      when indices ~* 'boutique en ligne\s*:?\s*non détectée|boutique non détectée|pas de boutique' then 'boutique'
    end as fait,
    case when appellation !~* '[()/]|opérateur|bio|vérifi|confirmer' then appellation end as app,
    case when commune !~ '[()]' then commune end as com
  from campagne_destinataires
  where statut = 'a_contacter' and phrase_perso is null
), v as (
  select id, fait, (id % 5)::int as k, com,
    coalesce('vos vins ' || case when app ~* '^[aeiouyéèêh]' then 'd''' else 'de ' end || app, 'vos vins') as quoi
  from base where fait is not null
)
update campagne_destinataires t
set phrase_perso = replace(replace(case v.fait
    when 'sans_site' then (array[
      'Je n''ai pas trouvé de site à votre nom, alors que {quoi} méritent d''être vus.',
      'En cherchant votre domaine sur internet, je n''ai trouvé aucun site à votre nom, et c''est dommage pour {quoi}.',
      'Je n''ai pas trouvé de site internet à votre nom : ceux qui cherchent {quoi} ne peuvent pas vous découvrir facilement.',
      'En cherchant les domaines de {commune}, je n''ai pas trouvé de site à votre nom.',
      'Je n''ai pas vu de site à votre nom en cherchant sur internet, ce qui laisse vos clients sans moyen simple de vous retrouver.'
    ])[case when k = 3 and com is null then 1 else k + 1 end]
    when 'inacc' then (array[
      'Votre site ne s''ouvrait pas lors de mon passage : vos clients qui vous cherchent risquent de tomber sur une erreur.',
      'Lors de mon passage, votre site n''était pas accessible, et un visiteur de passage a peu de chances de réessayer plus tard.',
      'En essayant d''ouvrir votre site, je n''ai pas pu y accéder, ce qui est dommage pour {quoi}.',
      'Votre site ne s''est pas ouvert lors de ma visite : je préférais vous le signaler avant qu''un client ne s''en aperçoive.',
      'Quand j''ai voulu consulter votre site, il ne s''ouvrait pas, ce qui peut décourager ceux qui cherchent {quoi}.'
    ])[k + 1]
    when 'http' then (array[
      'Votre site s''ouvre avec un avertissement « non sécurisé » dans le navigateur, ce qui peut faire fuir des visiteurs.',
      'En ouvrant votre site, mon navigateur affiche « non sécurisé », un signal qui peut décourager de nouveaux clients.',
      'Votre site s''affiche sans connexion sécurisée (http) et les navigateurs avertissent le visiteur : c''est pourtant simple à corriger.',
      'J''ai remarqué que votre site n''est pas en https : le navigateur signale « non sécurisé », ce qui peut inquiéter vos visiteurs.',
      'Votre site apparaît comme « non sécurisé » dans le navigateur, ce qui est dommage pour {quoi}.'
    ])[k + 1]
    when 'mob' then (array[
      'Sur téléphone, votre site me semble difficile à lire, alors que beaucoup de visiteurs vous cherchent depuis leur mobile.',
      'En ouvrant votre site sur un téléphone, j''ai trouvé la lecture peu confortable, alors que beaucoup de clients vous découvrent depuis leur mobile.',
      'Votre site me semble peu adapté à la lecture sur mobile, ce qui peut gêner ceux qui cherchent {quoi} depuis leur téléphone.',
      'J''ai regardé votre site sur téléphone : il m''a paru peu adapté à un petit écran, un point simple à améliorer.',
      'Sur un petit écran, votre site m''a paru peu adapté, ce qui peut compliquer la visite de vos clients sur mobile.'
    ])[k + 1]
    when 'boutique' then (array[
      'Je n''ai pas vu de vente en ligne sur votre site, alors que {quoi} pourraient se commander à distance.',
      'En parcourant votre site, je n''ai pas trouvé de boutique en ligne, ce qui limite les commandes de ceux qui ne peuvent pas passer au domaine.',
      'Sur votre site, je n''ai pas vu de possibilité de commander vos vins en ligne.',
      'Je n''ai pas repéré de boutique en ligne sur votre site : ceux qui voudraient commander {quoi} depuis chez eux n''ont pas de moyen évident de le faire.',
      'En visitant votre site, je n''ai pas vu de vente en ligne, une possibilité qui pourrait faire connaître {quoi} bien au-delà de votre région.'
    ])[k + 1]
  end, '{quoi}', v.quoi), '{commune}', coalesce(v.com, ''))
from v
where t.id = v.id;
