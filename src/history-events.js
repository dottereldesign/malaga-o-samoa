import { notes } from "./content.js";

// History draws on the same field notes as the rest of the Handbook.
const noteDetails = {
  [-800]: {
    art: "history/sherds", artCaption: "Artist’s study of tooth-stamped Lapita pottery.",
    icon: "pottery", sourceName: "National Park Service",
  },
  [-200]: {
    art: "history/foundations", artCaption: "A possible arrangement of foundation stones at Palauli.",
    icon: "pottery", sourceName: "Journal of Archaeological Science",
    source: "https://irma.nps.gov/DataStore/FileSource/Get/2244233?filename=Rieth+and+Hunt_JAS+2008.pdf#page=7",
  },
  1100: {
    art: "history/mound", artCaption: "An artist’s view of Pulemelei’s stone terraces.",
    icon: "mountain", sourceName: "The Pulemelei Investigations",
  },
  1200: {
    art: "history/adzes", artCaption: "Basalt adze blades for shaping wood.",
    icon: "canoe", sourceName: "Proceedings of the National Academy of Sciences",
  },
  1768: {
    art: "history/canoe", artCaption: "A model of an outrigger canoe and paddle.",
    icon: "canoe", sourceName: "Australian National University Press",
  },
  1830: {
    art: "history/landing", artCaption: "A wooden cross on a palm frond.",
    icon: "book", sourceName: "Te Ara",
  },
  1862: {
    art: "history/printing", artCaption: "A Bible, a dictionary and pieces of movable type.",
    icon: "book", sourceName: "Ministry for Pacific Peoples",
  },
  1905: {
    art: "history/lava", artCaption: "A young fern growing from cooled lava.",
    icon: "mountain", sourceName: "Samoa Tourism Authority",
    source: "https://www.samoa.travel/plan-book/activities/saleaula-lava-field",
  },
  1918: {
    art: "history/remembrance", artCaption: "Frangipani in memory of those who died.",
    icon: "flower", sourceName: "NZ History",
    source: "https://nzhistory.govt.nz/page/influenza-samoa",
  },
  1929: {
    art: "history/procession", artCaption: "A woven hat and a striped Mau lavalava.",
    icon: "flag", sourceName: "NZ History",
  },
  1950: {
    art: "history/migration", artCaption: "A suitcase and letters sent across the Pacific.",
    icon: "waves", sourceName: "Te Ara",
  },
  1962: {
    art: "history/independence", artCaption: "The Southern Cross on the flag of Samoa.",
    icon: "flag", sourceName: "Samoa Tourism Authority", date: "1 January 1962",
    source: "https://www.samoa.travel/discover/our-history/",
  },
  1982: {
    art: "history/oil", artCaption: "Coconut oil in a polished shell.",
    icon: "star", sourceName: "Museum of New Zealand Te Papa Tongarewa",
  },
  1996: {
    art: "history/artist", artCaption: "A painter’s palette and well-used brushes.",
    icon: "flower", sourceName: "Tautai Pacific Arts Trust",
  },
  2019: {
    art: "history/mat", artCaption: "The feathered edge of an ʻie Samoa.",
    icon: "star", sourceName: "UNESCO",
  },
  2025: {
    art: "history/weaving", artCaption: "Pandanus strips woven into a fine mat.",
    icon: "star", sourceName: "Samoa Global News",
  },
  9999: {
    art: "history/siapo", artCaption: "A wooden beater and patterned siapo.",
    icon: "building", sourceName: "Samoa Tourism Authority",
  },
};

const colonialBackground = "https://nzhistory.govt.nz/page/background-0";
const additionalEvents = [
  {
    year: 1899, date: "December 1899", title: "A border through the islands", icon: "document",
    art: "history/treaty", artCaption: "A dip pen and a sealed document.",
    body: "Britain, Germany and the United States agreed to divide the archipelago without consulting Samoans. The agreement assigned Upolu and Savaiʻi to Germany and the eastern islands to the United States. An overseas negotiation had drawn a political boundary through a shared island world.",
    source: colonialBackground, sourceName: "NZ History",
  },
  {
    year: 1909, date: "1909", title: "The Mau a Pule leaders go into exile", icon: "canoe",
    art: "history/exile", artCaption: "A basket and bundle evoke a family’s journey.",
    body: "On Savaiʻi, the orator Lauaki Namulauʻulu Mamoe led the Mau a Pule in opposition to German colonial rule. In 1909 the governor sent Lauaki and 71 others to Saipan, thousands of kilometres from home. Families as well as chiefs made that journey.",
    source: "https://www.archives.govt.nz/discover-our-stories/the-rise-of-the-mau-and-the-fall-of-colonial-rule-in-samoa",
    sourceName: "Archives New Zealand",
  },
  {
    year: 1914, date: "29 August 1914", title: "Troops land at Apia", icon: "flag",
    art: "history/wireless", artCaption: "A Morse key for sending wireless messages.",
    body: "Early in the First World War, New Zealand troops landed at Apia. Britain wanted control of the wireless station, which could carry messages across the Pacific. The following day a proclamation placed the western islands under military occupation.",
    source: colonialBackground, sourceName: "NZ History",
  },
  {
    year: 1930, date: "1930", title: "The women of the Mau", icon: "flag",
    art: "history/committee", artCaption: "A folding camera and the colours of the women’s Mau.",
    body: "When Mau men went into hiding after Black Saturday, women kept the campaign for self-government in public view. Their committee organised political protests. A group portrait taken that year records the women who carried the movement through this period.",
    source: "https://nzhistory.govt.nz/media/photo/womens-mau-committee", sourceName: "NZ History",
  },
  {
    year: 1984, date: "1984", title: "A university begins with one class", icon: "book",
    art: "history/university", artCaption: "A graduation cap and a rolled diploma.",
    body: "Forty-five students made up the first preparatory class at the National University of Samoa. Parliament had established the university so more Samoans could study at home. By 1990, graduates were collecting degrees in education and the arts.",
    source: "https://nus.edu.ws/about-us/", sourceName: "National University of Samoa",
  },
  {
    year: 2024, date: "October 2024", title: "Apia puts the ocean on the agenda", icon: "waves",
    art: "history/ocean", artCaption: "A breaking wave in the Pacific.",
    body: "At a Commonwealth gathering hosted by Samoa, countries adopted the Apia Ocean Declaration. Among its commitments was recognition of maritime boundaries as seas rise. For Pacific island countries, those lines mark the waters in which future generations can fish and make a living.",
    source: "https://thecommonwealth.org/news/chogm2024/commonwealth-nations-adopt-ocean-declaration",
    sourceName: "The Commonwealth",
  },
];

const existingEvents = notes.filter(note => note.group === "Island history").map(note => ({
  year: note.year,
  date: note.date,
  title: note.title,
  body: note.body,
  source: note.url,
  ...noteDetails[note.year],
}));

export const historyEvents = [...existingEvents, ...additionalEvents].sort((a, b) => a.year - b.year);
