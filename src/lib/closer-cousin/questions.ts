/**
 * Closer Cousin's questions. Each names its answer, and a unit test holds every one of them to the tree, so the two
 * would both have to be wrong in the same way for a wrong answer to slip through.
 */
import type { SpeciesId } from './species';

/** How hard a question is: a run asks every warm-up before the tricky ones, and the brutal ones last. */
export type Difficulty = 'warm-up' | 'tricky' | 'brutal';

/** One question: which of two is the subject's closer relative? */
export interface CousinQuestion {
  subject: SpeciesId;
  closer: SpeciesId;
  farther: SpeciesId;
  difficulty: Difficulty;
  /** Why, shown with the answer. */
  note: string;
}

type QuestionRow = [subject: SpeciesId, closer: SpeciesId, farther: SpeciesId, note: string];

const WARM_UPS: QuestionRow[] = [
  [
    'flyAgaric',
    'you',
    'oak',
    'Fungi aren’t plants. They share an ancestor with animals that no plant ever had, so a mushroom is your distant cousin.',
  ],
  [
    'seaAnemone',
    'moonJelly',
    'poinsettia',
    'It is named after a flower and sits still like one, but it’s an animal that stings its lunch, just as jellyfish do.',
  ],
  ['seahorse', 'tuna', 'horse', 'A seahorse is a fish that swims standing up. The horse part is only the face.'],
  ['hippo', 'blueWhale', 'wildBoar', 'Hippos are the closest living relatives of whales and dolphins.'],
  ['horseshoeCrab', 'gardenSpider', 'edibleCrab', 'It’s no crab. Horseshoe crabs belong with spiders and scorpions.'],
  [
    'tyrannosaurus',
    'chicken',
    'crocodile',
    'Birds are living dinosaurs, from the same two-legged, meat-eating branch as T. rex.',
  ],
  [
    'chimpanzee',
    'you',
    'gorilla',
    'Chimps and humans share a more recent ancestor with each other than either does with gorillas.',
  ],
  [
    'echidna',
    'platypus',
    'hedgehog',
    'The spines are a coincidence. Echidnas and platypuses are the only mammals left that lay eggs.',
  ],
  [
    'thylacine',
    'redKangaroo',
    'wolf',
    'The “Tasmanian tiger” looked like a wolf but carried its young in a pouch, as kangaroos do.',
  ],
  [
    'barnacle',
    'edibleCrab',
    'limpet',
    'Under the shell is a crustacean, glued down by its head and kicking food in with its feet.',
  ],
  [
    'giantPanda',
    'polarBear',
    'redPanda',
    'Giant pandas are true bears. Red pandas had the name first, and sit nearer to raccoons.',
  ],
  ['octopus', 'gardenSnail', 'salmon', 'Octopuses are molluscs, like the snails eating your lettuce.'],
  [
    'crocodile',
    'chicken',
    'komodoDragon',
    'Crocodiles and birds are the last of the line that gave us the dinosaurs. Lizards split off long before.',
  ],
  ['tomato', 'potato', 'pear', 'Tomatoes and potatoes are both nightshades of the genus Solanum.'],
  [
    'platypus',
    'you',
    'mallard',
    'Bill and eggs aside, it feeds its young on milk and has fur. It’s a mammal, like you.',
  ],
  ['koala', 'redKangaroo', 'polarBear', 'Koala “bears” are marsupials, and no kind of bear.'],
  ['staghornCoral', 'moonJelly', 'kelp', 'Corals are colonies of tiny animals with stinging cells, like jellyfish.'],
  ['dolphin', 'giraffe', 'whiteShark', 'Dolphins descend from four-legged hoofed mammals that went back to the sea.'],
  [
    'penguin',
    'albatross',
    'puffin',
    'Puffins look the part, but penguins’ nearest relatives are the great ocean wanderers.',
  ],
];

const TRICKY: QuestionRow[] = [
  [
    'mantaRay',
    'whiteShark',
    'tuna',
    'Rays are flattened sharks, near enough, with skeletons of cartilage rather than bone.',
  ],
  [
    'portugueseManOWar',
    'staghornCoral',
    'octopus',
    'Those tentacles sting as a coral’s do. It’s a floating colony, not one animal.',
  ],
  [
    'hyena',
    'meerkat',
    'wolf',
    'Hyenas look like dogs but sit on the cat side of the carnivores, right beside the mongooses.',
  ],
  [
    'hyrax',
    'asianElephant',
    'guineaPig',
    'This furry lump is one of the elephant’s closest living relatives, along with manatees.',
  ],
  [
    'manatee',
    'africanElephant',
    'dolphin',
    'Manatees took to the water separately from whales. Look at the toenails: elephant.',
  ],
  ['walrus', 'polarBear', 'manatee', 'Seals and walruses are carnivores, close to bears and weasels.'],
  [
    'flyingFox',
    'blueWhale',
    'mouse',
    'Bats aren’t flying mice. They belong with whales, horses and cats, far from the rodents.',
  ],
  ['mouse', 'you', 'hedgehog', 'Rodents and primates share a branch. Hedgehogs are over with the bats and whales.'],
  ['rabbit', 'you', 'wildcat', 'Rabbits, rodents and primates all sit on one branch, and cats on another.'],
  [
    'tenrec',
    'africanElephant',
    'hedgehog',
    'Tenrecs evolved spines on their own. They belong to an African group with elephants and aardvarks.',
  ],
  [
    'aardvark',
    'manatee',
    'giantAnteater',
    'Both eat ants with a long sticky tongue, and each came up with it separately.',
  ],
  ['giantAnteater', 'sloth', 'aardvark', 'Sloths and anteaters are sister groups from South America.'],
  ['armadillo', 'sloth', 'pangolin', 'Armour evolved twice. Armadillos belong with sloths and anteaters.'],
  ['pangolin', 'lion', 'armadillo', 'Under the scales is the closest living relative of the cats, dogs and bears.'],
  ['sugarGlider', 'redKangaroo', 'squirrel', 'It glides like a flying squirrel, but it’s a marsupial.'],
  [
    'colugo',
    'you',
    'flyingFox',
    'Colugos glide on skin like a bat’s, but they’re among the primates’ closest relatives.',
  ],
  [
    'ayeAye',
    'you',
    'squirrel',
    'Its front teeth never stop growing, like a rodent’s, but the aye-aye is a lemur, and so a primate.',
  ],
  [
    'rhino',
    'horse',
    'hippo',
    'Rhinos and horses carry their weight on an odd number of toes. Hippos are over with the whales.',
  ],
  ['crestedPorcupine', 'guineaPig', 'hedgehog', 'Porcupines are rodents. Hedgehogs aren’t.'],
  [
    'baboon',
    'you',
    'spiderMonkey',
    'African and Asian monkeys are closer to apes like you than to the monkeys of the Americas.',
  ],
  ['falcon', 'macaw', 'goldenEagle', 'DNA moved falcons away from the eagles and in beside parrots and songbirds.'],
  [
    'hummingbird',
    'swift',
    'swallow',
    'Hummingbirds and swifts are sister groups. Swallows are songbirds that fly the same way.',
  ],
  [
    'puffin',
    'herringGull',
    'penguin',
    'Puffins are cousins of gulls that took up diving in the north, as penguins did in the south.',
  ],
  [
    'americanRobin',
    'blackbird',
    'europeanRobin',
    'Homesick settlers named it for its red breast. It’s a thrush, like the blackbird.',
  ],
  [
    'slowWorm',
    'komodoDragon',
    'grassSnake',
    'A slow worm is a lizard that lost its legs, on the same branch as the Komodo dragon.',
  ],
  ['caecilian', 'commonFrog', 'grassSnake', 'Neither worm nor snake: caecilians are amphibians without legs.'],
  [
    'salmon',
    'you',
    'whiteShark',
    'Salmon and people both descend from fish with bony skeletons. Sharks had already gone their own way.',
  ],
  ['electricEel', 'piranha', 'europeanEel', 'Electric eels aren’t eels. They’re closer to piranhas and catfish.'],
  [
    'shipworm',
    'mussel',
    'earthworm',
    'The “worm” that sank ships is a clam with a tiny shell, which it uses as a drill.',
  ],
  [
    'woodlouse',
    'lobster',
    'houseCentipede',
    'Woodlice are crustaceans that moved ashore. They still breathe with a kind of gill.',
  ],
  [
    'termite',
    'cockroach',
    'woodAnt',
    'Termites are cockroaches that turned social. Ants belong with the wasps and bees.',
  ],
  [
    'honeybee',
    'lobster',
    'gardenSpider',
    'Insects grew out of the crustaceans’ branch, which makes a bee closer to a lobster than to a spider.',
  ],
  [
    'sagoPalm',
    'scotsPine',
    'coconutPalm',
    'The sago palm is a cycad. It bears cones, not flowers, and is no palm at all.',
  ],
  ['cacao', 'cotton', 'coffee', 'Chocolate and your T-shirt come from the same family, the mallows.'],
  ['pineapple', 'wheat', 'mango', 'Pineapples are closer to grasses than to almost anything else in the fruit bowl.'],
  [
    'slimeMould',
    'you',
    'oak',
    'Slime moulds aren’t fungi or plants, and they sit nearer to animals than to anything green.',
  ],
  [
    'saguaro',
    'beet',
    'poinsettia',
    'Cacti are cousins of beetroot. Poinsettia belongs to the spurges, some of which copy cacti spine for spine.',
  ],
  [
    'mammoth',
    'asianElephant',
    'africanElephant',
    'Ancient DNA settled it: mammoths and Asian elephants are closer to each other than either is to African ones.',
  ],
];

const BRUTAL: QuestionRow[] = [
  [
    'mole',
    'blueWhale',
    'nakedMoleRat',
    'Moles aren’t rodents. They share a branch with bats, cats, horses and, yes, whales.',
  ],
  [
    'moonJelly',
    'you',
    'combJelly',
    'They look alike, but comb jellies split from the rest of the animals before jellyfish and you did.',
  ],
  [
    'seaSquirt',
    'you',
    'lancelet',
    'The lancelet looks like a little fish and the sea squirt like a wet sock, but the sock is your nearer relative.',
  ],
  ['lungfish', 'you', 'coelacanth', 'Of all living fish, lungfish are your closest relatives.'],
  ['coelacanth', 'you', 'tuna', 'Those fleshy fins are built on bones like the ones in your arm.'],
  [
    'tarsier',
    'you',
    'ringTailedLemur',
    'Tarsiers were long lumped in with lemurs, but they’re on the monkey and ape side.',
  ],
  ['orangutan', 'you', 'gibbon', 'Orangutans are great apes, as you are. Gibbons branched off earlier.'],
  [
    'redPanda',
    'raccoon',
    'giantPanda',
    'Red pandas belong with raccoons and weasels. Two unrelated animals ended up with one name and one diet.',
  ],
  ['walrus', 'raccoon', 'wolf', 'Walruses, bears, raccoons and weasels share a branch that dogs had already left.'],
  [
    'blueWhale',
    'bison',
    'wildBoar',
    'Whales sit inside the even-toed hoofed mammals, and pigs branched off before whales and cattle parted.',
  ],
  ['tapir', 'rhino', 'wildBoar', 'That snout says pig, but the tapir’s nearest relatives are rhinos.'],
  ['muskOx', 'ibex', 'bison', 'A musk ox is, in effect, an enormous goat.'],
  ['nakedMoleRat', 'guineaPig', 'brownRat', 'Neither mole nor rat. It sits with the guinea pigs and porcupines.'],
  ['capybara', 'guineaPig', 'beaver', 'Capybaras are, more or less, guinea pigs the size of a dog.'],
  [
    'kiwiBird',
    'emu',
    'ostrich',
    'Kiwis are closer to Australia’s emu than to Africa’s ostrich, though none of the three can fly.',
  ],
  [
    'flamingo',
    'grebe',
    'greyHeron',
    'Nobody saw this coming until DNA: flamingos’ closest relatives are the dumpy, diving grebes.',
  ],
  ['swift', 'hummingbird', 'swallow', 'Swifts and swallows share a job, not a family.'],
  ['greenTurtle', 'chicken', 'komodoDragon', 'DNA puts turtles beside crocodiles and birds, not lizards.'],
  [
    'tuatara',
    'grassSnake',
    'crocodile',
    'It looks like a lizard but isn’t one. It is the last of a sister line to all lizards and snakes.',
  ],
  [
    'tyrannosaurus',
    'hummingbird',
    'triceratops',
    'T. rex was on the branch that became birds. Triceratops was on the other side of the dinosaurs.',
  ],
  ['axolotl', 'commonFrog', 'komodoDragon', 'Salamanders are shaped like lizards, but they’re amphibians.'],
  ['sunfish', 'porcupinefish', 'tuna', 'The ocean sunfish is a giant, flattened relative of the pufferfish.'],
  [
    'europeanEel',
    'seahorse',
    'seaLamprey',
    'Lampreys have no jaws, and split from the rest of the vertebrates before sharks, eels or you.',
  ],
  ['vampireSquid', 'octopus', 'squid', 'Despite the name, it is closer to octopuses.'],
  [
    'nautilus',
    'octopus',
    'gardenSnail',
    'A coiled shell doesn’t make a snail. The nautilus is a cephalopod, like octopuses.',
  ],
  [
    'earthworm',
    'octopus',
    'houseCentipede',
    'Earthworms share a branch with molluscs. Centipedes are on the other one, with insects.',
  ],
  ['kingCrab', 'hermitCrab', 'edibleCrab', 'King crabs evolved from hermit crabs that gave up their borrowed shells.'],
  [
    'houseCentipede',
    'honeybee',
    'scorpion',
    'Centipedes and insects chew with the same kind of jaws. Scorpions have pincers by the mouth instead.',
  ],
  ['mantis', 'cockroach', 'cricket', 'Take away the praying arms and a mantis is close kin to the cockroach.'],
  [
    'truffle',
    'morel',
    'chanterelle',
    'Truffles and morels shoot spores from tiny sacs. Chanterelles belong with the mushrooms.',
  ],
  [
    'potatoBlight',
    'kelp',
    'flyAgaric',
    'The blight behind the Irish famine isn’t a fungus. Its relatives are brown seaweeds.',
  ],
  [
    'seaLettuce',
    'oak',
    'kelp',
    'Green seaweeds are on the same branch as land plants. Brown ones like kelp turned seaweed on their own.',
  ],
  [
    'horsetail',
    'bracken',
    'scotsPine',
    'Horsetails look like tiny conifers, but they make spores and sit with the ferns.',
  ],
  [
    'bracken',
    'oak',
    'haircapMoss',
    'Ferns and oaks both have veins to carry water. Mosses branched off before those evolved.',
  ],
  [
    'ginkgo',
    'scotsPine',
    'oak',
    'Those leaves turn gold every autumn, but a ginkgo never flowers. It’s with the conifers and cycads.',
  ],
  [
    'lotus',
    'planeTree',
    'waterLily',
    'Same pond, same look, no close kin. The lotus is nearer to the plane trees that line city streets.',
  ],
  ['papaya', 'cabbage', 'mango', 'Papayas share the cabbages’ order, and their peppery mustard oils: taste the seeds.'],
  [
    'blackPepper',
    'avocado',
    'chilli',
    'Peppercorns and chillies share only a name. Black pepper is on the avocado’s branch.',
  ],
  ['vanilla', 'onion', 'coconutPalm', 'Vanilla is an orchid, and orchids share an order with onions and asparagus.'],
  [
    'rafflesia',
    'poinsettia',
    'titanArum',
    'The two giants of stink are strangers. Rafflesia, the largest flower of all, is close to the spurges.',
  ],
  [
    'venusFlytrap',
    'saguaro',
    'pitcherPlant',
    'Plants learnt to eat meat many times over. The flytrap is on the cactus branch.',
  ],
  ['kiwifruit', 'bilberry', 'mango', 'Kiwifruit and bilberries belong to one order, along with tea.'],
  ['cannabis', 'fig', 'tomato', 'Hemp and figs sit in neighbouring families, near the nettles.'],
  ['peanut', 'pea', 'walnut', 'Peanuts are beans that ripen underground.'],
  ['potato', 'chilli', 'sweetPotato', 'Potatoes are nightshades, like chillies. The sweet potato is a morning glory.'],
  ['bamboo', 'wheat', 'coconutPalm', 'Bamboo is a grass, however tall it grows.'],
];

const asQuestions = (rows: readonly QuestionRow[], difficulty: Difficulty): CousinQuestion[] =>
  rows.map(([subject, closer, farther, note]) => ({ subject, closer, farther, difficulty, note }));

/** Every question, easiest first. */
export const QUESTIONS: readonly CousinQuestion[] = [
  ...asQuestions(WARM_UPS, 'warm-up'),
  ...asQuestions(TRICKY, 'tricky'),
  ...asQuestions(BRUTAL, 'brutal'),
];
