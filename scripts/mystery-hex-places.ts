/** Places Mystery Hex's puzzles are made from: chosen by hand to be known, varied and rich in records. */

export interface PuzzlePlace {
  /** What the answer is called once it is found. */
  name: string;
  /** Its country, or its region where a country says less. */
  region: string;
  lng: number;
  lat: number;
  /** The names of its five clues, chosen from its candidates by hand; the build puts them in order. */
  clues: readonly string[];
}

/** One place a line: name | region | longitude | latitude | its clues' names. */
const PLACES = `
Cape Town | South Africa | 18.45 | -34.0 | Common Starling; Rock Hyrax; Brown Fur Seal; Hartlaub's Gull; Marbled Leaf-toed Gecko
Kruger National Park | South Africa | 31.55 | -24.9 | Plain Tiger Butterfly; Painted Reed Frog; Grey Go-away-bird; Impala; Burchell's Starling
Durban | South Africa | 30.9 | -29.75 | Rock Hyrax; Vervet Monkey; Bronze Mannikin; White-eared Barbet; Black-headed Dwarf Chameleon
Maasai Mara | Kenya | 35.2 | -1.5 | Leopard Tortoise; Lilac-breasted Roller; Common Ostrich; Lion; Tsessebe
Nairobi | Kenya | 36.85 | -1.3 | Serrated Hinged Terrapin; Impala; Blue Monkey; Variable Sunbird; Rüppell's Robin-Chat
Mombasa | Kenya | 39.6 | -3.9 | Green Sea Turtle; Blue Monkey; Brown-breasted Barbet; Golden Palm Weaver; Hildegarde's Tomb Bat
Serengeti | Tanzania | 34.8 | -2.4 | Flap-necked Chameleon; Lilac-breasted Roller; Superb Starling; Lion; Tsessebe
Ngorongoro Crater | Tanzania | 35.6 | -3.2 | Common Ostrich; Grey Crowned-Crane; Spotted Hyena; Thomson's Gazelle; Rufous-tailed Weaver
Bwindi Forest | Uganda | 29.7 | -1.0 | Common Bulbul; Blue Monkey; Montane side-striped chameleon; L'Hoest's Monkey; Red-faced Woodland-Warbler
Okavango Delta | Botswana | 23.2 | -19.4 | Leopard Tortoise; Blacksmith Lapwing; Burchell's Starling; Tsessebe; Lechwe
Victoria Falls | Zambia and Zimbabwe | 25.85 | -17.9 | Tropical House Gecko; Common Warthog; Chacma Baboon; Trumpeter Hornbill; Collared Palm-Thrush
Etosha | Namibia | 16.4 | -19.0 | Leopard Tortoise; Blacksmith Lapwing; White-quilled Bustard; Common Wildebeest; Springbok
Walvis Bay | Namibia | 14.6 | -22.9 | Kelp Gull; Brown Fur Seal; Hartlaub's Gull; Namaqua Chameleon; Heaviside's Dolphin
Andasibe | Madagascar | 48.4 | -18.9 | Oustalet's Giant Chameleon; Souimanga Sunbird; Pitta-like Ground-Roller; Common Brown Lemur; Greater Bamboo Lemur
Mauritius | Indian Ocean | 57.5 | -20.3 | Long-tailed Macaque; Tailless Tenrec; Red Fody; Pink Pigeon; Ornate Day Gecko
Addis Ababa | Ethiopia | 38.75 | 9.0 | Painted Lady; Common Crane; Pied Crow; Black-winged Lovebird; Wattled Ibis
Banjul | The Gambia | -16.6 | 13.4 | Pioneer White; Hooded Vulture; Striped Ground Squirrel; Green Monkey; Grayish Eagle-Owl
Accra | Ghana | -0.2 | 5.7 | Pied Crow; Straw-coloured Fruit Bat; Western Plantain-eater; Double-toothed Barbet; Yellow-billed Shrike
Marrakesh | Morocco | -8.0 | 31.4 | Painted Lady; Barbary Macaque; Moussier's Redstart; Levaillant's Woodpecker; Atlas Day Gecko
Tenerife | Canary Islands, Spain | -16.6 | 28.3 | Common Bottlenose Dolphin; Short-finned Pilot Whale; Laurel Pigeon; Bolle's Pigeon; Boettger's Lizard
Cairo | Egypt | 31.3 | 30.0 | Hooded Crow; Laughing Dove; Common Bulbul; White-crowned Wheatear; African Green Bee-eater
London | England | -0.1 | 51.5 | Palmate Newt; Common lizard; Common Wood-Pigeon; Red Fox; Hazel Dormouse
Cairngorms | Scotland | -3.6 | 57.1 | Common Chaffinch; Eurasian Red Squirrel; Red Deer; Kentish Glory; Plain Clay
Shetland | Scotland | -1.2 | 60.3 | Hooded Crow; Arctic Tern; Common Porpoise; Great Skua; Atlantic Puffin
Dublin | Ireland | -6.3 | 53.3 | Common Hedgehog; Grey Seal; Brent Goose; Roseate Tern; Manx Shearwater
Reykjavik | Iceland | -21.8 | 64.1 | Humpback Whale; Whooper Swan; Atlantic Puffin; Arctic Tern; Rock Ptarmigan
Svalbard | Norway | 15.6 | 78.2 | Barnacle Goose; Walrus; Arctic Fox; King Eider; Ivory Gull
Tromsø | Norway | 19.0 | 69.6 | Eurasian Magpie; Orca; Reindeer; King Eider; White-billed Diver
Stockholm | Sweden | 18.0 | 59.3 | Common lizard; Mallard; Eurasian Blackbird; Common Hedgehog; Soprano Pipistrelle
Helsinki | Finland | 25.0 | 60.3 | Smooth Newt; Brown Hare; Eurasian Red Squirrel; Common Rosefinch; Sedge Warbler
Camargue | France | 4.6 | 43.6 | Pond Slider; Wild Boar; Coypu; Greater Flamingo; Pin-tailed Sandgrouse
Chamonix | France | 6.9 | 45.9 | Common Wall Lizard; Black Grouse; Wallcreeper; Bearded Vulture; Alpine Ibex
Doñana | Spain | -6.4 | 37.0 | Small White; Giant Noctule; Granada Hare; Collared Pratincole; Yellow-crowned Bishop
Mallorca | Spain | 2.9 | 39.6 | Wall Brown; Eurasian Pine Marten; Sperm Whale; Thekla's Lark; Audouin's Gull
Lisbon | Portugal | -9.1 | 38.7 | Common Dolphin; Moorish Gecko; Zitting Cisticola; Spotless Starling; Lusitanian Parsley Frog
Danube Delta | Romania | 29.0 | 45.0 | Golden Jackal; European Roller; Red-footed Falcon; Great White Pelican; Dalmatian Pelican
Lesbos | Greece | 26.3 | 39.2 | Red Fox; Pale Small-branded Swift; Caspian Whipsnake; Masked Shrike; Krüper's Nuthatch
Crete | Greece | 24.9 | 35.2 | Stone Marten; Eurasian Griffon; Eleonora's Falcon; Western Caspian Turtle; Ocellated Bronze Skink
Rome | Italy | 12.5 | 41.9 | Smooth Newt; Coypu; Hooded Crow; Yellow-legged Gull; Crested Porcupine
Istanbul | Turkey | 29.0 | 41.1 | Common Bottlenose Dolphin; Greek Tortoise; Alexandrine Parakeet; Pygmy Cormorant; Yelkouan Shearwater
Cyprus | Mediterranean Sea | 33.0 | 34.9 | Red Fox; Common Chameleon; Spur-winged Lapwing; Black Francolin; Long-eared Hedgehog
Tel Aviv | Israel | 34.85 | 32.1 | Green Toad; Laughing Dove; Spur-winged Lapwing; Golden Jackal; Mountain Gazelle
Dubai | United Arab Emirates | 55.3 | 25.1 | Green Sea Turtle; Five-striped Palm Squirrel; Blue-Spotted Arab; Red-tailed Shrike; White-eared Bulbul
Tbilisi | Georgia | 44.8 | 41.7 | Greater Horseshoe Bat; Lesser Grey Shrike; Armenian Gull; Caspian Bent-toed Gecko; Dahl's Lizard
Mumbai | India | 72.95 | 19.1 | Three-striped Palm Squirrel; Bonnet Macaque; Alexandrine Parakeet; Spot-breasted Fantail; Giri's Geckoella
Delhi | India | 77.2 | 28.6 | Golden Jackal; Plain Tiger Butterfly; House Crow; Yellow-footed Green Pigeon; Five-striped Palm Squirrel
Ranthambore | India | 76.5 | 26.0 | Red-vented Bulbul; Sambar; White-browed Fantail; Mugger Crocodile; Tiger
Kochi | India | 76.6 | 10.0 | Large-billed Crow; White-cheeked Barbet; Waynad bush frog; Gaur; Lion-tailed Macaque
Kaziranga | India | 93.3 | 26.6 | Rhesus Macaque; Smooth-coated Otter; Red-necked Keelback; Gray-headed Fish-Eagle; Pallas's Fish-Eagle
Kathmandu | Nepal | 85.3 | 27.7 | Common Mormon Swallowtail; Chocolate Pansy; House Crow; Rhesus Macaque; Grey-hooded Warbler
Yala | Sri Lanka | 81.4 | 6.4 | Common Water Monitor; Painted Stork; Spot-billed Pelican; Chital; Tufted Gray Langur
Thimphu | Bhutan | 89.6 | 27.5 | Oriental Turtle-Dove; Rufous Sibia; Assam Macaque; Satyr Tragopan; White-bellied Heron
Bangkok | Thailand | 100.5 | 13.8 | Pallas' Squirrel; Longtail Mabuya; Zebra Dove; Streak-eared Bulbul; Variable Squirrel
Singapore | Southeast Asia | 103.8 | 1.35 | Spotted Dove; Greenhouse Frog; Common Sun Skink; Lesser Short-nosed Fruit Bat; Plantain Squirrel
Kinabalu | Borneo, Malaysia | 116.5 | 6.0 | Common Water Monitor; Prevost's Squirrel; Plume-toed Swiftlet; Jentink's Squirrel; Chestnut-hooded Laughingthrush
Kinabatangan | Borneo, Malaysia | 118.2 | 5.5 | Estuarine Crocodile; Common Water Monitor; Green Imperial Pigeon; Proboscis Monkey; Maroon Langur
Bali | Indonesia | 115.2 | -8.4 | Spotted Dove; Hawksbill Sea Turtle; Long-tailed Macaque; Tokay Gecko; Cave Swiftlet
Komodo | Indonesia | 119.5 | -8.55 | Green Sea Turtle; Hawksbill Sea Turtle; Green Junglefowl; Yellow-crested Cockatoo; Komodo Dragon
Manila | Philippines | 121.0 | 14.6 | Common House Gecko; Flat-tailed House Gecko; Finlayson's Squirrel; Golden-bellied Gerygone; Grey-rumped Swiftlet
Hong Kong | China | 114.15 | 22.4 | Pond Slider; Red-whiskered Bulbul; Rhesus Macaque; Greater Short-nosed Fruit Bat; Masked Laughingthrush
Shanghai | China | 121.4 | 31.2 | Pond Slider; Common Mormon; Pallas' Squirrel; Crested Myna; Yellow-billed Grosbeak
Taipei | Taiwan | 121.5 | 25.0 | Pond Slider; Crab-eating Mongoose; Masked Palm Civet; Light-vented Bulbul; Black-collared Starling
Seoul | South Korea | 127.0 | 37.5 | Eurasian Tree Sparrow; Red-banded Snake; Striped Field Mouse; Brown-eared Bulbul; Water Deer
Tokyo | Japan | 139.7 | 35.7 | Common Raccoon; Kajika Frog; Large-billed Crow; Pale Grass Blue; Brown-eared Bulbul
Hokkaido | Japan | 144.4 | 43.2 | Red Fox; Whooper Swan; Sika Deer; Steller's Sea Eagle; Red-crowned Crane
Okinawa | Japan | 128.1 | 26.6 | Brown-eared Bulbul; Blue Rock-Thrush; Paper Kite; Habu; Green Grass Lizard
Darwin | Australia | 131.0 | -12.5 | Blue Moon; Grassland Melomys; Agile Wallaby; White-gaped Honeyeater; Rufous-banded Honeyeater
Cairns | Australia | 145.7 | -17.0 | Green Sea Turtle; Willie Wagtail; Peaceful Dove; Musky Rat-kangaroo; Spectacled Flying Fox
Brisbane | Australia | 153.0 | -27.5 | Platypus; Koala; Carpet Python; Noisy Miner; Scaly-breasted Lorikeet
Sydney | Australia | 151.1 | -33.8 | Small White; Common Grass-Blue; Pied Currawong; Common Brushtail Possum; Long-nosed Bandicoot
Melbourne | Australia | 145.0 | -37.8 | Small White; Common Bluetongue; Short-beaked Echidna; Rakali; Rainbow Lorikeet
Hobart | Tasmania, Australia | 147.3 | -42.9 | Common Brushtail Possum; Superb Fairywren; Rufous-bellied Pademelon; Metallic Cool-skink; Forest Raven
Perth | Australia | 115.9 | -32.0 | Humpback Whale; Moon Moth; Splendid Fairywren; Singing Honeyeater; Quokka
Alice Springs | Australia | 133.9 | -23.7 | Common Wallaroo; Crested Pigeon; Central Bearded Dragon; Black-flanked Rock Wallaby; Red-browed Pardalote
Auckland | New Zealand | 174.8 | -36.9 | Common Brushtail Possum; Dark-flecked Garden Sunskink; Tūī; Wrybill; Citrus Flower Moth
Dunedin | New Zealand | 170.6 | -45.8 | Common Hedgehog; Long-nosed Fur Seal; Spotted Shag; Jewelled gecko; Yellow-eyed Penguin
Stewart Island | New Zealand | 168.1 | -46.9 | White-tailed Deer; Long-nosed Fur Seal; Grey-brown cutworm; Variable Oystercatcher; Red-crowned Parakeet
Port Moresby | Papua New Guinea | 147.3 | -9.4 | Cane Toad; Helmeted Friarbird; Obscure Skink; Rainbow-skink; Raggiana Bird-of-Paradise
Nouméa | New Caledonia | 166.6 | -22.2 | Humpback Whale; Dugong; Greater Seasnake; Grey-Eared Honeyeater; Egg-eating Sea Snake
Oahu | Hawaii, United States | -157.95 | 21.45 | Humpback Whale; Common Myna; Mourning Gecko; False Killer Whale; White Tern
Anchorage | Alaska, United States | -149.8 | 61.2 | Camberwell Beauty; Black-capped Chickadee; Elk; Black-billed Magpie; Masked Shrew
Churchill | Manitoba, Canada | -94.1 | 58.7 | White-crowned Sparrow; Willow Grouse; Beluga; Polar Bear; Iris Rover
Vancouver | Canada | -123.1 | 49.25 | Pond Slider; Common Seal; Spotted Towhee; Douglas's Squirrel; Glaucous-winged Gull
Banff | Canada | -115.6 | 51.2 | Wood Frog; Black-billed Magpie; Boreal Chickadee; Common Golden-mantled Ground Squirrel; Columbian Ground Squirrel
Toronto | Canada | -79.4 | 43.7 | Small White; Pond Slider; Common Raccoon; Ring-billed Gull; Long-tailed Duck
St John's | Newfoundland, Canada | -52.8 | 47.5 | Common Starling; Black-legged Kittiwake; Humpback Whale; Atlantic Puffin; Thick-billed Murre
Yellowstone | United States | -110.5 | 44.6 | Boreal Chorus Frog; Mountain Chickadee; Clark's Nutcracker; Pronghorn; Uinta Ground Squirrel
Monterey Bay | California, United States | -121.8 | 36.6 | Pond Slider; Anna's Hummingbird; Black Phoebe; Risso's Dolphin; Sea Otter
Joshua Tree | California, United States | -116.1 | 33.9 | Common Raven; Desert Cottontail; Common Side-blotched Lizard; Common Sagebrush Lizard; White-tailed Antelope Squirrel
Tucson | Arizona, United States | -110.9 | 32.2 | Woodhouse's Toad; Desert Cottontail; Cliff Chipmunk; Verdin; Rufous-winged Sparrow
Big Bend | Texas, United States | -103.3 | 29.3 | Common Side-blotched Lizard; Cactus Deermouse; Scaled Quail; Nelson's Pocket Mouse; Colima Warbler
Everglades | Florida, United States | -80.8 | 25.5 | Common Raccoon; Boat-tailed Grackle; Brown Anole; Spot-breasted Oriole; Peters's Rock Agama
New York City | United States | -73.95 | 40.75 | Painted Turtle; Common Raccoon; Common Starling; Diamondback Terrapin; Laughing Gull
Great Smoky Mountains | United States | -83.5 | 35.6 | Tufted Titmouse; White-footed Mouse; Golden Mouse; Blue Ridge Two-lined Salamander; Red-cheeked Salamander
Mexico City | Mexico | -99.15 | 19.35 | House Finch; Mountain Tree Frog; Ringtail; Red-bellied Squirrel; Black-backed Oriole
Cancún | Mexico | -87.1 | 20.8 | Common Raccoon; Great-tailed Grackle; Tropical Mockingbird; White-nosed Coati; Black Spiny-tailed Iguana
La Paz | Baja California, Mexico | -110.2 | 24.1 | Magnificent Frigatebird; Zebra-tailed Lizard; Yellow-footed Gull; Little Desert Pocket Mouse; Black Jackrabbit
Monteverde | Costa Rica | -84.8 | 10.3 | Green Iguana; Great Kiskadee; White-nosed Coati; Talamancan Deermouse; Purple-throated Mountain-gem
Panama City | Panama | -79.6 | 9.1 | Green Iguana; Blue-gray Tanager; Keel-billed Toucan; Lesser Capybara; Geoffroy's Tamarin
Havana | Cuba | -82.4 | 23.0 | Turkey Vulture; Northern Mockingbird; Red-Legged Thrush; Great Lizard-Cuckoo; West Indian Woodpecker
Trinidad | Caribbean Sea | -61.3 | 10.6 | Red-tailed Squirrel; Spectacled Caiman; Map Treefrog; Scarlet Ibis; Green-Throated Mango
San Juan | Puerto Rico | -66.1 | 18.3 | Green Iguana; Buffy Flower Bat; Gray Kingbird; Zenaida Dove; Krug's Anole
Galápagos | Ecuador | -90.5 | -0.6 | Black Rat; Blue-footed Booby; Marine Iguana; Small Ground Finch; Isabela Lava Lizard
Quito | Ecuador | -78.6 | -0.1 | Black Witch; Rufous-collared Sparrow; Spectacled Bear; Mountain Tapir; Black-tailed Trainbearer
Cusco | Peru | -72.2 | -13.3 | Rufous-collared Sparrow; Chiguanco Thrush; Southern Viscacha; Ocellated Piculet; Green-and-white Hummingbird
Tambopata | Peru | -69.3 | -12.8 | Cane Toad; Brown Capuchin; Black-fronted Nunbird; Black-capped Squirrel Monkey; Black-capped Parakeet
Manaus | Brazil | -60.0 | -3.0 | Black Vulture; Spectacled Caiman; Little Chachalaca; Bare-eared Squirrel Monkey; Pied Tamarin
Pantanal | Brazil | -56.7 | -16.7 | Giant Ameiva; Capybara; Yellow-billed Cardinal; Chaco Chachalaca; Hooded Capuchin
Rio de Janeiro | Brazil | -43.2 | -22.8 | Great Kiskadee; Palm Tanager; Big-eared Opossum; Black Capuchin; Rio Tree Frog
Iguazu Falls | Argentina and Brazil | -54.4 | -25.6 | Tropical House Gecko; Jaguar; Eared Dove; Sayaca Tanager; Azara's Agouti
Buenos Aires | Argentina | -58.5 | -34.6 | Moorish Gecko; Capybara; White-eared Opossum; Rufous Hornero; Rosy-billed Pochard
Valdés Peninsula | Argentina | -64.2 | -42.6 | Southern Elephant Seal; Guanaco; Snowy Sheathbill; Elegant Crested Tinamou; Southern Right Whale
Ushuaia | Tierra del Fuego, Argentina | -68.2 | -54.7 | Humpback Whale; American Beaver; Crested Duck; Kelp Goose; Dolphin Gull
Torres del Paine | Chile | -72.9 | -51.0 | Rufous-collared Sparrow; Mountain Lion; Upland Goose; Guanaco; Bronze-winged Duck
Santiago | Chile | -70.6 | -33.4 | Rock Dove; Culpeo; Weeping Lizard; Plain-mantled Tit-Spinetail; Elegant Fat-tailed Mouse Opossum
Falkland Islands | South Atlantic Ocean | -58.0 | -51.7 | Leopard Seal; Commerson's Dolphin; Southern Rockhopper Penguin; Kelp Goose; White-bridled Finch
South Georgia | South Atlantic Ocean | -36.6 | -54.3 | Humpback Whale; Southern Elephant Seal; King Penguin; Light-mantled Albatross; Antarctic Tern
`;

/** The places, in the order written above. */
export const PUZZLE_PLACES: readonly PuzzlePlace[] = PLACES.trim()
  .split('\n')
  .map((line) => {
    const [name, region, lng, lat, clues] = line.split('|').map((part) => part.trim());
    return { name: name!, region: region!, lng: Number(lng), lat: Number(lat), clues: clues!.split('; ') };
  });
