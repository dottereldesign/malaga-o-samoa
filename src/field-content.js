const tourism = "https://www.samoa.travel/";
const tea = "https://teara.govt.nz/en/samoans/page-1";
const fineMat = "https://ich.unesco.org/en/RL/ie-samoa-fine-mat-and-its-cultural-value-01499";

function stop(id, name, island, region, type, icon, xy, intro, story, visit, path) {
  const url = tourism + path;
  return { id, name, island, region, type, icon, xy, intro, story, visit, url, storyLink: url };
}

export const morePlaces = [
  stop("vailima", "Vailima Botanical Gardens", "Upolu", "Vailima", "Garden walk", "flower", [-13.865,-171.779],
    "Walk through the reserve gardens beside the Loimata o Apaula stream.",
    "On the wooded slopes above Apia, paths through the gardens lead towards the freshwater stream. The reserve’s information centre introduces the plants and wildlife of this part of Upolu.",
    "Ask at the information centre for the garden route. The climb up Mount Vaea is a separate walk.", "plan-book/activities/vailima-national-reserve/"),
  stop("vaea", "Mount Vaea", "Upolu", "Vailima", "Forest hike", "mountain", [-13.865,-171.788],
    "Climb through forest above Vailima for a view over Apia.",
    "The trail leads to the grave of Robert Louis Stevenson. In Samoa he was known as Tusitala, teller of tales. From the ridge, the town and harbour come into view below.",
    "Start at Vailima National Reserve. Ask which route suits your time and the condition of the track after rain.", "plan-book/activities/mt-vaea/"),
  stop("fugalei", "Fugalei Produce Market", "Upolu", "Central Apia", "Market", "basket", [-13.836,-171.773],
    "Browse produce stalls in Apia and ask what is in season.",
    "The market brings growers and shoppers together in town. Look for taro and coconuts, then ask a stallholder how their family prepares what they sell.",
    "Bring small tālā notes and a bag. Ask before taking a photograph of a stall or its owner.", "plan-book/activities/fugalei-fresh-produce-market/"),
  stop("tiavi", "Papapapaitai Falls", "Upolu", "Tiavi highlands", "Lookout", "mountain", [-13.957,-171.782],
    "Look across a forested gorge to a ribbon of water falling into the valley.",
    "The Cross Island Road climbs away from the coast and passes a lookout above the falls. The height and vegetation of the interior are easiest to see from this side of the gorge.",
    "Use the roadside viewing area. This stop is for looking across the gorge, and cloud can obscure the view.", "experience/places-to-explore/waterfalls/"),
  stop("alofaaga", "Alofaaga Blowholes", "Savaiʻi", "Taga", "Coastal lookout", "waves", [-13.799,-172.526],
    "Watch ocean swells send spray through openings in the lava coast.",
    "Waves enter passages beneath the rock at Taga. As a swell pushes into a passage, water bursts from the opening overhead. Each swell brings a different rhythm.",
    "Ask the village attendants where to stand and follow their directions. Stay back from openings and breaking waves.", "plan-book/activities/alofaaga-blowholespa-sopoia-cave/"),
  stop("salelologa-market", "Salelologa Market", "Savaiʻi", "Salelologa", "Market", "basket", [-13.735,-172.224],
    "Pick up fruit or baked goods near the bus terminal on Savaiʻi.",
    "Produce, household goods and handicrafts share space at the market near the wharf. It is a good first stop to see what people grow and make on the island.",
    "Allow time between the market and your ferry check-in. Ask makers about materials if you are choosing a woven item.", "experience/foodies/markets-to-visit/"),
];

export const activityTypes = {
  "Swimming": ["Beach", "Freshwater pool", "Waterfall", "Coastal garden"],
  "Walks & views": ["Garden walk", "Forest hike", "Lookout", "Coastal lookout", "Volcanic heritage", "Waterfall"],
  "Culture & heritage": ["Culture", "Volcanic heritage", "Forest hike"],
  "Food & markets": ["Market", "Culture"],
  "Transport": ["Ferry"],
};
function history(year, date, title, body, url) {
  return { year, date, title, body, url, group: "Island history", icon: "book" };
}
export const moreNotes = [
  history(-800, "Around 800 BCE", "Pottery beneath the lagoon", "At Mulifanua on Upolu, pieces of clay pots survive beneath the water near the ferry landing. Some bear patterns pressed into wet clay with a toothed tool. These Lapita vessels are among the earliest physical traces of people making a home in the Samoan islands.", "https://home.nps.gov/npsa/learn/nature/upload/NatHistGuideAS09.pdf#page=21"),
  history(-200, "Around 200 BCE onward", "Homes inland at Palauli", "Long before its great mound took shape, people lived on the land at Pulemelei on Savaiʻi. Archaeologists have traced an early settlement layer beneath the later stone landscape. A single place holds evidence of many generations of building.", "https://www.si.edu/object/samoan-archaeology-and-cultural-heritage-monuments-and-people-memory-and-history-helene-martinsson%3Asiris_sil_1079003"),
  history(1100, "About 1100–1400 CE", "Raising Pulemelei in stone", "At Palauli, builders gathered volcanic stone into a vast raised platform. Excavations reveal successive construction phases. The surviving terraces tell us how people built together, even where the exact uses of the mound remain uncertain.", "https://www.diva-portal.org/smash/get/diva2%3A926766/FULLTEXT01.pdf#page=9"),
  history(1200, "Around 1200 CE onward", "Stone tools crossed the ocean", "Across the archipelago on Tutuila, specialist workshops shaped basalt into adzes for woodworking. The chemistry of the stone lets researchers trace its journeys. Stone from Tutuila has been identified as far away as Mangaia in the Cook Islands, a tangible link between island communities.", "https://pmc.ncbi.nlm.nih.gov/articles/PMC4115531/"),
  history(1768, "1768", "Canoes off Manuʻa", "In May, people from the eastern Samoan islands paddled out to a French ship near Manuʻa. Five men approached in one canoe. The ship’s journal preserves a visitor’s glimpse of an ocean that Samoan crews already knew how to travel.", "https://press-files.anu.edu.au/downloads/press/p52931/html/ch02.html"),
  history(1830, "1830", "A landing at Sapapaliʻi", "John Williams arrived on Savaiʻi with Pacific Island teachers who helped establish the Christian mission. Its history is still visible in village churches. If you hear the evening sā, pause and let your host tell you when village activity resumes.", tea),
  history(1862, "1862", "Gagana Samoa on the printed page", "A complete Samoan Bible appeared in print in 1862. That year also saw the publication of a Samoan grammar and dictionary. For people who knew words through speech, prayer and song, books offered another way to pass them on.", "https://www.mpp.govt.nz/assets/Resources/Orthography-guidelines/gagana-samoa-orthography-guidelines.pdf"),
  history(1905, "1905–1911", "When lava reached the villages", "Matavanu erupted on Savaiʻi. Lava crossed inhabited land and reached the coast. At Saleaula the walls of a church rise out of the hardened flow. A village guide can show where people once gathered before the ground itself changed.", tourism+"discover/our-history/"),
  history(1918, "1918", "Families remember the influenza epidemic", "Influenza reached Apia aboard the Talune. In the islands then administered as Western Samoa, more than one in five people died. The scale of the loss meant that families also lost elders, caregivers and people who carried their histories.", tea),
  history(1950, "1950s onward", "ʻĀiga across the ocean", "Samoans had travelled to Aotearoa New Zealand for decades. In the 1950s migration grew, and relatives made homes on both sides of the ocean. The story of a Samoan family can lead from a village to an Auckland neighbourhood and back again.", tea),
  history(1982, "1982", "An ʻumusaga in Auckland", "A photograph held by Te Papa shows Uli and his wife at a ceremony in Henderson marking the completion of his peʻa. The ʻumusaga includes anointing the wearer and giving gifts to the tattooist. This family photograph records a Samoan ceremony carried across the ocean.", "https://collections.tepapa.govt.nz/object/128454"),
  history(1996, "1996", "A Pacific gathering in Apia", "At the South Pacific Festival of Arts in Apia, Samoan artist Fatu Feuʻu was photographed at work. His paintings draw on forms familiar from siapo, weaving, carving and tatau. A painted canvas became another setting for those forms.", "https://www.tautai.org/k-i-v-a-fatu-feuu"),
  history(2019, "2019", "The fine mat and the families it joins", "UNESCO inscribed the ʻie Samoa and its cultural value on its heritage list. A fine mat can change hands at an important family occasion. Its value lies in the work of the weaver and the relationship acknowledged when it is given.", fineMat),
  history(2025, "2025", "The weavers of Manunu", "In November, the women’s committee of Manunu in Anoamaʻa celebrated the end of a months-long fine-mat weaving programme. It gives a village and a date to a living practice often seen only as a finished mat at a ceremony.", "https://samoaglobalnews.com/manunu-women-showcase-fine-mats-as-minister-highlights-16-days-of-activism-message/"),
  history(9999, "Today", "Meet the makers in Apia", "At Samoa Cultural Village, ask which makers are working that day. Watching bark become siapo, or seeing stones prepared for an umu, gives you a chance to ask who taught the skill and how the next generation learns it.", tourism+"plan-book/activities/samoa-cultural-village/"),
  {group:"Village etiquette", icon:"book", id:"coast",title:"Nafanua and Falealupo", body:"In a Samoan oral tradition, Nafanua takes up arms after learning of the suffering of her uncle Taʻii. The story ties kinship and responsibility to Falealupo on Savaiʻi. Families and storytellers may tell it differently. The linked account is one telling.",url:"https://home.nps.gov/npsa/learn/historyculture/nafanua.htm"},
  {group:"Food",icon:"basket",id:"umu",title:"What goes into an umu?",body:"Hot volcanic stones provide the heat for an umu. Breadfruit and taro can cook alongside parcels of palusami, young taro leaves wrapped around coconut cream. If you join a demonstration, watch how the cook arranges the food around the stones.",url:tourism+"experience/foodies/foods-to-try/"},
  {group:"Food",icon:"basket",id:"oka",title:"What is oka?",body:"Oka is a chilled dish of raw fish. Lemon brings a sharp note to the coconut cream, while onion and chilli give each bite a little heat.",url:tourism+"experience/foodies/foods-to-try/"},
  {group:"Food",icon:"basket",id:"niu",title:"At the fruit stall",body:"Look for small, sweet bananas, papaya and starfruit. Ask for a niu if you’d like to drink coconut water straight from a young coconut.",url:tourism+"experience/foodies/foods-to-try/"},
  {group:"Language",icon:"book",id:"greetings",title:"A greeting and a thank-you",body:"Say tālofa when you meet someone and faʻafetai to thank them. The catch in the middle of faʻafetai is a consonant. Listen to the way your host says their village name and try it back to them.",url:tourism+"discover/our-culture/language/"},
];
