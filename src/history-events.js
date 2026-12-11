import { notes } from "./content.js";

// Keep the existing Handbook stories as the text shared by every timeline style.
const noteDetails = {
  [-800]: {
    icon: "pottery", sourceName: "National Park Service",
    art: "history/pottery-sherds", artSize: [960, 480],
    artCaption: "Artist’s study of pottery fragments with tooth-stamped decoration.",
  },
  [-200]: {
    icon: "pottery", sourceName: "Journal of Archaeological Science",
    source: "https://irma.nps.gov/DataStore/FileSource/Get/2244233?filename=Rieth+and+Hunt_JAS+2008.pdf#page=7",
  },
  1100: { icon: "mountain", sourceName: "The Pulemelei Investigations" },
  1200: { icon: "canoe", sourceName: "Proceedings of the National Academy of Sciences" },
  1768: { icon: "canoe", sourceName: "Australian National University Press" },
  1830: { icon: "book", sourceName: "Te Ara" },
  1862: { icon: "book", sourceName: "Ministry for Pacific Peoples" },
  1905: {
    icon: "mountain", sourceName: "Samoa Tourism Authority",
    source: "https://www.samoa.travel/plan-book/activities/saleaula-lava-field",
    art: "places/saleaula", artCaption: "The church at Saleaula today, surrounded by Matavanu’s lava.",
  },
  1918: {
    icon: "flower", sourceName: "NZ History",
    source: "https://nzhistory.govt.nz/page/influenza-samoa",
  },
  1929: { icon: "flag", sourceName: "NZ History" },
  1950: { icon: "waves", sourceName: "Te Ara" },
  1962: {
    icon: "flag", sourceName: "Samoa Tourism Authority", date: "1 January 1962",
    source: "https://www.samoa.travel/discover/our-history/",
  },
  1982: { icon: "star", sourceName: "Museum of New Zealand Te Papa Tongarewa" },
  1996: { icon: "flower", sourceName: "Tautai Pacific Arts Trust" },
  2019: {
    icon: "star", sourceName: "UNESCO",
    art: "history/pandanus-weaving", artSize: [960, 640], artCaption: "Illustration of pandanus strips being woven.",
  },
  2025: { icon: "star", sourceName: "Samoa Global News" },
  9999: {
    icon: "building", sourceName: "Samoa Tourism Authority",
    art: "places/apia", artCaption: "A display fale at Samoa Cultural Village in Apia.",
  },
};

const colonialBackground = "https://nzhistory.govt.nz/page/background-0";
const additionalEvents = [
  {
    year: 1899, date: "December 1899", title: "A border through the islands", icon: "document",
    body: "Britain, Germany and the United States agreed to divide the archipelago without consulting Samoans. The agreement assigned Upolu and Savaiʻi to Germany and the eastern islands to the United States. An overseas negotiation had drawn a political boundary through a shared island world.",
    source: colonialBackground, sourceName: "NZ History",
  },
  {
    year: 1909, date: "1909", title: "The Mau a Pule leaders go into exile", icon: "canoe",
    body: "On Savaiʻi, the orator Lauaki Namulauʻulu Mamoe led the Mau a Pule in opposition to German colonial rule. In 1909 the governor sent Lauaki and 71 others to Saipan, thousands of kilometres from home. Families as well as chiefs made that journey.",
    source: "https://www.archives.govt.nz/discover-our-stories/the-rise-of-the-mau-and-the-fall-of-colonial-rule-in-samoa",
    sourceName: "Archives New Zealand",
  },
  {
    year: 1914, date: "29 August 1914", title: "Troops land at Apia", icon: "flag",
    body: "Early in the First World War, New Zealand troops landed at Apia. Britain wanted control of the wireless station, which could carry messages across the Pacific. The following day a proclamation placed the western islands under military occupation.",
    source: colonialBackground, sourceName: "NZ History",
  },
  {
    year: 1930, date: "1930", title: "The women of the Mau", icon: "flag",
    body: "When Mau men went into hiding after Black Saturday, women kept the campaign for self-government in public view. Their committee organised political protests. A group portrait taken that year records the women who carried the movement through this period.",
    source: "https://nzhistory.govt.nz/media/photo/womens-mau-committee", sourceName: "NZ History",
  },
  {
    year: 1984, date: "1984", title: "A university begins with one class", icon: "book",
    body: "Forty-five students made up the first preparatory class at the National University of Samoa. Parliament had established the university so more Samoans could study at home. By 1990, graduates were collecting degrees in education and the arts.",
    source: "https://nus.edu.ws/about-us/", sourceName: "National University of Samoa",
  },
  {
    year: 2024, date: "October 2024", title: "Apia puts the ocean on the agenda", icon: "waves",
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
