/**
 * The tree of life Closer Cousin takes its answers from: only as much of it as the game's species need.
 *
 * It follows published phylogenies, not taxonomic ranks, which often disagree (GBIF files birds and crocodiles in
 * separate classes). A branch is drawn only where recent studies broadly agree. Where they don't, the lineages hang
 * side by side from the same clade, so `closerOf` calls it a tie and no question can be asked about it. Left open on
 * purpose:
 *  - sponges or comb jellies as the first animals to branch off (jellyfish are closer to us than comb jellies either way)
 *  - whether starfish are closer to us than to insects and snails (deuterostomes): no starfish in the game
 *  - whether the pronghorn is closer to giraffes, or red algae to green plants: neither is in the game
 *  - the order of the great laurasiatherian lines (bats, hoofed mammals, carnivores), and of most bird orders
 */
import type { SpeciesId } from './species';

/** A group of everything descended from one ancestor. */
export interface Clade {
  /** What it holds, in plain words. */
  name: string;
  scientificName: string;
  members: readonly (Clade | SpeciesId)[];
}

const clade = (name: string, scientificName: string, members: Clade['members']): Clade => ({
  name,
  scientificName,
  members,
});

const PRIMATES = clade('Primates', 'Primates', [
  clade('Lemurs and kin', 'Strepsirrhini', ['ringTailedLemur', 'ayeAye']),
  clade('Tarsiers, monkeys and apes', 'Haplorhini', [
    'tarsier',
    clade('Monkeys and apes', 'Simiiformes', [
      'spiderMonkey',
      clade('Old World monkeys and apes', 'Catarrhini', [
        'baboon',
        clade('Apes', 'Hominoidea', [
          'gibbon',
          clade('Great apes', 'Hominidae', [
            'orangutan',
            clade('African apes', 'Homininae', [
              'gorilla',
              clade('Humans and chimps', 'Hominini', ['you', 'chimpanzee']),
            ]),
          ]),
        ]),
      ]),
    ]),
  ]),
]);

const RODENTS = clade('Rodents', 'Rodentia', [
  'squirrel',
  'beaver',
  clade('Mice and rats', 'Murinae', ['mouse', 'brownRat']),
  clade('Guinea pigs, porcupines and mole-rats', 'Ctenohystrica', [
    'nakedMoleRat',
    'crestedPorcupine',
    clade('Cavies', 'Caviidae', ['guineaPig', 'capybara']),
  ]),
]);

const CARNIVORANS = clade('Carnivorans', 'Carnivora', [
  clade('Cat-like carnivorans', 'Feliformia', [
    clade('Cats', 'Felidae', ['wildcat', 'lion']),
    clade('Hyenas, mongooses and kin', 'Herpestoidea', ['hyena', 'meerkat']),
  ]),
  clade('Dog-like carnivorans', 'Caniformia', [
    'wolf',
    clade('Bears, seals, raccoons and kin', 'Arctoidea', [
      'walrus',
      clade('Bears', 'Ursidae', ['polarBear', 'giantPanda']),
      clade('Raccoons, weasels and kin', 'Musteloidea', ['redPanda', 'raccoon']),
    ]),
  ]),
]);

const EVEN_TOED = clade('Even-toed hoofed mammals and whales', 'Artiodactyla', [
  'wildBoar',
  clade('Whales, hippos and ruminants', 'Cetruminantia', [
    clade('Whales and hippos', 'Whippomorpha', ['hippo', clade('Whales', 'Cetacea', ['blueWhale', 'dolphin'])]),
    clade('Ruminants', 'Ruminantia', [
      'giraffe',
      clade('Cattle, goats and antelopes', 'Bovidae', [
        'bison',
        clade('Goats, sheep and kin', 'Caprini', ['muskOx', 'ibex']),
      ]),
    ]),
  ]),
]);

const LAURASIATHERIANS = clade('Bats, whales, cats, horses and kin', 'Laurasiatheria', [
  clade('Hedgehogs, moles and shrews', 'Eulipotyphla', ['hedgehog', 'mole']),
  'flyingFox',
  clade('Carnivorans and pangolins', 'Ferae', ['pangolin', CARNIVORANS]),
  clade('Odd-toed hoofed mammals', 'Perissodactyla', [
    'horse',
    clade('Rhinos and tapirs', 'Ceratomorpha', ['tapir', 'rhino']),
  ]),
  EVEN_TOED,
]);

const AFROTHERIANS = clade('African mammals', 'Afrotheria', [
  'aardvark',
  'tenrec',
  clade('Elephants, manatees and hyraxes', 'Paenungulata', [
    'manatee',
    'hyrax',
    clade('Elephants', 'Elephantidae', [
      'africanElephant',
      clade('Asian elephants and mammoths', 'Elephantina', ['asianElephant', 'mammoth']),
    ]),
  ]),
]);

const MAMMALS = clade('Mammals', 'Mammalia', [
  clade('Egg-laying mammals', 'Monotremata', ['platypus', 'echidna']),
  clade('Marsupials and placental mammals', 'Theria', [
    clade('Marsupials', 'Marsupialia', [
      'thylacine',
      clade('Kangaroos, koalas and possums', 'Diprotodontia', [
        'koala',
        clade('Kangaroos and possums', 'Phalangerida', ['redKangaroo', 'sugarGlider']),
      ]),
    ]),
    clade('Placental mammals', 'Placentalia', [
      AFROTHERIANS,
      clade('Sloths, anteaters and armadillos', 'Xenarthra', [
        'armadillo',
        clade('Sloths and anteaters', 'Pilosa', ['giantAnteater', 'sloth']),
      ]),
      clade('Northern placental mammals', 'Boreoeutheria', [
        LAURASIATHERIANS,
        clade('Primates, rodents and kin', 'Euarchontoglires', [
          clade('Rodents and rabbits', 'Glires', ['rabbit', RODENTS]),
          clade('Primates and colugos', 'Primatomorpha', ['colugo', PRIMATES]),
        ]),
      ]),
    ]),
  ]),
]);

const BIRDS = clade('Birds', 'Aves', [
  clade('Ostriches, emus and kiwis', 'Palaeognathae', [
    'ostrich',
    clade('Emus and kiwis', 'Novaeratitae', ['emu', 'kiwiBird']),
  ]),
  clade('Most living birds', 'Neognathae', [
    clade('Fowl', 'Galloanserae', ['chicken', 'mallard']),
    clade('Modern birds other than fowl', 'Neoaves', [
      'greyHeron',
      clade('Flamingos and grebes', 'Mirandornithes', ['flamingo', 'grebe']),
      clade('Swifts and hummingbirds', 'Apodiformes', ['hummingbird', 'swift']),
      clade('Penguins and albatrosses', 'Austrodyptornithes', ['penguin', 'albatross']),
      clade('Gulls, auks and waders', 'Charadriiformes', ['puffin', 'herringGull']),
      clade('Land birds', 'Telluraves', [
        'goldenEagle',
        clade('Falcons, parrots and songbirds', 'Australaves', [
          'falcon',
          clade('Parrots and songbirds', 'Psittacopasseres', [
            'macaw',
            clade('Songbirds', 'Passeriformes', [
              'swallow',
              'europeanRobin',
              clade('True thrushes', 'Turdus', ['americanRobin', 'blackbird']),
            ]),
          ]),
        ]),
      ]),
    ]),
  ]),
]);

const REPTILES = clade('Reptiles, birds included', 'Sauropsida', [
  clade('Lizards, snakes and tuatara', 'Lepidosauria', [
    'tuatara',
    clade('Lizards and snakes', 'Squamata', [
      'grassSnake',
      clade('Monitor lizards, slow worms and kin', 'Anguimorpha', ['komodoDragon', 'slowWorm']),
    ]),
  ]),
  clade('Turtles, crocodiles and birds', 'Archelosauria', [
    'greenTurtle',
    clade('Crocodiles, dinosaurs and birds', 'Archosauria', [
      'crocodile',
      clade('Dinosaurs, birds included', 'Dinosauria', [
        'triceratops',
        clade('Two-legged meat-eating dinosaurs and birds', 'Theropoda', ['tyrannosaurus', BIRDS]),
      ]),
    ]),
  ]),
]);

const RAY_FINNED_FISH = clade('Ray-finned fish', 'Actinopterygii', [
  'europeanEel',
  clade('Most other bony fish', 'Clupeocephala', [
    clade('Carp, piranhas and electric eels', 'Ostariophysi', ['electricEel', 'piranha']),
    clade('Salmon and spiny-rayed fish', 'Euteleosteomorpha', [
      'salmon',
      clade('Perch-like fish', 'Percomorpha', [
        'tuna',
        'seahorse',
        clade('Pufferfish and sunfish', 'Tetraodontiformes', ['sunfish', 'porcupinefish']),
      ]),
    ]),
  ]),
]);

const CHORDATES = clade('Animals with a notochord', 'Chordata', [
  'lancelet',
  clade('Vertebrates and sea squirts', 'Olfactores', [
    'seaSquirt',
    clade('Vertebrates', 'Vertebrata', [
      'seaLamprey',
      clade('Jawed vertebrates', 'Gnathostomata', [
        clade('Sharks and rays', 'Elasmobranchii', ['whiteShark', 'mantaRay']),
        clade('Bony vertebrates', 'Osteichthyes', [
          RAY_FINNED_FISH,
          clade('Lobe-finned fish and land vertebrates', 'Sarcopterygii', [
            'coelacanth',
            clade('Lungfish and land vertebrates', 'Rhipidistia', [
              'lungfish',
              clade('Four-limbed vertebrates', 'Tetrapoda', [
                clade('Amphibians', 'Lissamphibia', [
                  'caecilian',
                  clade('Frogs and salamanders', 'Batrachia', ['commonFrog', 'axolotl']),
                ]),
                clade('Mammals and reptiles', 'Amniota', [MAMMALS, REPTILES]),
              ]),
            ]),
          ]),
        ]),
      ]),
    ]),
  ]),
]);

const ARTHROPODS = clade('Arthropods', 'Arthropoda', [
  clade('Spiders, scorpions and horseshoe crabs', 'Chelicerata', ['horseshoeCrab', 'gardenSpider', 'scorpion']),
  clade('Insects, crustaceans and centipedes', 'Mandibulata', [
    'houseCentipede',
    clade('Insects and crustaceans', 'Pancrustacea', [
      clade('Crabs, barnacles and woodlice', 'Multicrustacea', [
        'barnacle',
        clade('Crabs, lobsters and woodlice', 'Malacostraca', [
          'woodlouse',
          clade('Crabs and lobsters', 'Decapoda', [
            'lobster',
            clade('True crabs and hermit crabs', 'Meiura', [
              'edibleCrab',
              clade('Hermit and king crabs', 'Paguroidea', ['hermitCrab', 'kingCrab']),
            ]),
          ]),
        ]),
      ]),
      clade('Insects', 'Insecta', [
        clade('Bees, ants and wasps', 'Aculeata', ['honeybee', 'woodAnt']),
        clade('Crickets, cockroaches, mantises and kin', 'Polyneoptera', [
          'cricket',
          clade('Mantises, cockroaches and termites', 'Dictyoptera', [
            'mantis',
            clade('Cockroaches and termites', 'Blattodea', ['cockroach', 'termite']),
          ]),
        ]),
      ]),
    ]),
  ]),
]);

const MOLLUSCS = clade('Molluscs', 'Mollusca', [
  clade('Snails, slugs and limpets', 'Gastropoda', ['gardenSnail', 'limpet']),
  clade('Clams, mussels and kin', 'Bivalvia', ['shipworm', 'mussel']),
  clade('Octopuses, squid and nautiluses', 'Cephalopoda', [
    'nautilus',
    clade('Octopuses and squid', 'Coleoidea', [
      'squid',
      clade('Octopuses and vampire squid', 'Vampyropoda', ['octopus', 'vampireSquid']),
    ]),
  ]),
]);

const ANIMALS = clade('Animals', 'Animalia', [
  'combJelly',
  clade('Jellyfish, corals and two-sided animals', 'Planulozoa', [
    clade('Jellyfish, corals and anemones', 'Cnidaria', [
      clade('Corals and anemones', 'Hexacorallia', ['staghornCoral', 'seaAnemone']),
      clade('Jellyfish and siphonophores', 'Medusozoa', ['moonJelly', 'portugueseManOWar']),
    ]),
    clade('Two-sided animals', 'Bilateria', [
      CHORDATES,
      clade('Arthropods, molluscs, worms and kin', 'Protostomia', [
        ARTHROPODS,
        clade('Molluscs, earthworms and kin', 'Lophotrochozoa', ['earthworm', MOLLUSCS]),
      ]),
    ]),
  ]),
]);

const FUNGI = clade('Fungi', 'Fungi', [
  clade('Mushrooms and kin', 'Basidiomycota', ['flyAgaric', 'chanterelle']),
  clade('Truffles, morels and yeasts', 'Ascomycota', ['truffle', 'morel']),
]);

const ROSIDS = clade('Roses, cabbages, cacao and kin', 'Rosids', [
  clade('Cabbages, cacao, mangoes and kin', 'Malvids', [
    'mango',
    clade('Cabbages, papayas and kin', 'Brassicales', ['papaya', 'cabbage']),
    clade('Mallows, cotton and cacao', 'Malvaceae', ['cacao', 'cotton']),
  ]),
  // Chloroplast and nuclear genes disagree on which of the other two these belong with.
  clade('Spurges and rafflesias', 'Malpighiales', ['rafflesia', 'poinsettia']),
  clade('Beans, roses, oaks and kin', 'Nitrogen-fixing clade', [
    clade('Beans', 'Fabaceae', ['peanut', 'pea']),
    clade('Oaks and walnuts', 'Fagales', ['oak', 'walnut']),
    clade('Roses, figs, hemp and kin', 'Rosales', [
      'pear',
      clade('Figs, nettles and hemp', 'Urticalean rosids', ['fig', 'cannabis']),
    ]),
  ]),
]);

const ASTERIDS_AND_KIN = clade('Daisies, cacti, potatoes and kin', 'Superasterids', [
  clade('Cacti, beets and flytraps', 'Caryophyllales', [
    'venusFlytrap',
    clade('Cacti and beets', 'Core Caryophyllales', ['saguaro', 'beet']),
  ]),
  clade('Daisies, blueberries, potatoes and kin', 'Asterids', [
    clade('Blueberries, kiwifruit and kin', 'Ericales', ['pitcherPlant', 'kiwifruit', 'bilberry']),
    clade('Coffee, potatoes and kin', 'Lamiids', [
      'coffee',
      clade('Potatoes, bindweeds and kin', 'Solanales', [
        'sweetPotato',
        clade('Nightshades', 'Solanaceae', ['chilli', clade('Potatoes and tomatoes', 'Solanum', ['potato', 'tomato'])]),
      ]),
    ]),
  ]),
]);

const FLOWERING_PLANTS = clade('Flowering plants', 'Angiospermae', [
  'waterLily',
  clade('Most flowering plants', 'Mesangiospermae', [
    clade('Avocados, peppers and magnolias', 'Magnoliids', ['avocado', 'blackPepper']),
    clade('Grasses, palms, lilies and kin', 'Monocots', [
      'titanArum',
      clade('Grasses, palms and orchids', 'Petrosaviidae', [
        clade('Orchids, onions and asparagus', 'Asparagales', ['vanilla', 'onion']),
        clade('Palms, grasses and pineapples', 'Commelinids', [
          'coconutPalm',
          clade('Grasses and pineapples', 'Poales', ['pineapple', clade('Grasses', 'Poaceae', ['wheat', 'bamboo'])]),
        ]),
      ]),
    ]),
    clade('Plants with two seed leaves', 'Eudicots', [
      clade('Lotuses, plane trees and proteas', 'Proteales', ['lotus', 'planeTree']),
      clade('Most plants with two seed leaves', 'Core eudicots', [ROSIDS, ASTERIDS_AND_KIN]),
    ]),
  ]),
]);

const GREEN_PLANTS = clade('Green plants and green algae', 'Viridiplantae', [
  'seaLettuce',
  clade('Land plants', 'Embryophyta', [
    'haircapMoss',
    clade('Plants with veins', 'Tracheophyta', [
      clade('Ferns and horsetails', 'Polypodiopsida', ['bracken', 'horsetail']),
      clade('Seed plants', 'Spermatophyta', [
        clade('Conifers, cycads and ginkgo', 'Gymnospermae', ['ginkgo', 'sagoPalm', 'scotsPine']),
        FLOWERING_PLANTS,
      ]),
    ]),
  ]),
]);

/** Every species in the game, under the clades they share. */
export const TREE = clade('Everything with a cell nucleus', 'Eukaryota', [
  clade('Animals, fungi and slime moulds', 'Amorphea', [
    'slimeMould',
    clade('Animals and fungi', 'Opisthokonta', [ANIMALS, FUNGI]),
  ]),
  clade('Brown seaweeds and water moulds', 'Stramenopiles', ['kelp', 'potatoBlight']),
  GREEN_PLANTS,
]);
