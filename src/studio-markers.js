import {STUDIO_MARKERS} from "./studio-marker-catalog.js";
import {visitorServices} from "./visitor-services.js";
import {naturalMarker} from "./studio-natural-markers.js";
import "./studio-markers.css";
import "./studio-signs.css";

// Each type has a cut-paper silhouette, a second plane of colour and engraved
// highlights. A separate stroke drawing keeps the fine-line styles legible.
// All glyphs share the same 32-unit optical grid with the two map controls.
const art = {
  "Beach": [
    "M2 27Q5 22 14 22Q18 17 18 11L21 10Q22 17 19 22Q26 22 30 27Z M18 11Q10 11 7 19Q5 11 13 9Q9 8 4 10Q8 4 16 7Q14 4 11 3Q17 1 20 7Q23 1 29 4Q24 5 22 9Q29 8 30 16Q26 12 22 12Q27 15 25 20Z",
    "M3 27Q6 22 14 23L13 25L20 23Q26 23 29 27Z M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
    "M16 22L19 14L18 22ZM10 26L16 25L14 26Z",
    "M2 27Q9 21 16 23Q23 22 30 27H2ZM14 23Q18 18 18 11M19 22Q21 17 20 11M18 11Q9 11 7 18Q6 11 14 9Q10 7 5 10Q10 3 18 8Q19 3 26 3Q22 6 22 9Q29 9 30 15Q25 11 22 12Q26 15 25 19Z",
    "#12663f","#ffb537","Beach",
  ],
  "Freshwater pool": [
    "M2 21L5 11L11 4L20 3L27 9L30 20L24 25L6 25ZM8 20Q10 9 16 9Q23 9 24 20L21 18Q18 12 14 17L12 20Z",
    "M1 22Q5 19 10 20T20 20T31 22Q27 30 16 29Q5 29 1 22",
    "M5 22Q8 21 13 22T24 21Q22 24 15 24T5 22M11 26H21Q17 29 11 26M8 12L12 6L16 5L12 8ZM20 6L25 10L27 15Z",
    "M3 20L6 11L11 5L20 4L27 11L29 20M9 17Q16 3 23 17M2 22Q6 20 10 22T18 22T26 22L30 21M7 27Q10 25 14 27T23 27",
    "#385975","#12bfdf","Pool",
  ],
  "Culture": [
    "M1 16Q3 7 13 5L16 2L19 5Q29 7 31 16L27 17V25H30V28H2V25H5V17ZM8 17H14V25H8ZM18 17H24V25H18Z",
    "M1 16Q3 7 13 5L16 2L19 5Q29 7 31 16Z",
    "M5 14Q8 8 12 8L8 14ZM14 14L16 6L17 14ZM21 8Q25 9 27 14H24Z",
    "M2 16Q5 6 14 5L16 3L18 5Q27 6 30 16ZM6 16V26M26 16V26M16 16V26M2 27H30M10 12L13 8M22 12L19 8",
    "#7f3822","#efa53e","Culture",
  ],
  "Ferry": [
    "M2 18H5V10H10V6H16V2H19V6H22V10H27V18H31L26 25H7ZM1 27Q5 25 9 27T17 27T25 27L31 26Q28 30 25 30Q21 28 17 30Q13 28 9 30Q4 30 1 27",
    "M2 18H31L26 25H7Z M19 2L27 4L19 6Z",
    "M8 12H12V16H8ZM14 12H18V16H14ZM20 12H24V16H20ZM12 8H20V10H12ZM6 20H28L27 21.5H7Z",
    "M3 18H30L26 24M7 24L3 18M7 18V10H25V18M12 10V6H20V10M16 6V2M12 14H13M19 14H20M2 27Q6 24 10 27T18 27T26 27L30 26",
    "#143a61","#f45338","Ferry",
  ],
  "Volcanic heritage": [
    "M2 28L9 17L12 10H20L24 18L31 28ZM16 8Q11 6 15 4Q17 3 16 1Q21 4 18 5Q16 6 16 8M21 8Q23 6 21 4Q26 7 21 8",
    "M12 10H20L24 18L19 15L17 21L14 15L9 18Z",
    "M7 26L12 19L10 25ZM20 19L25 26H23Z",
    "M2 28L9 17L12 10H20L24 18L30 28ZM9 17L14 15L17 21L19 15L24 18M14 6Q11 5 15 2M20 6L21 4",
    "#423758","#ff5e23","Lava",
  ],
  "Waterfall": [
    "M1 25L4 9L9 5H22L28 11L31 25ZM4 6Q5 1 11 2L14 6ZM21 7Q24 1 28 4L24 8Z",
    "M10 6H22Q19 11 24 22L30 24Q28 29 16 29Q4 29 2 24L9 22Q14 11 10 6",
    "M13 7Q17 12 12 21L10 21Q14 13 13 7M18 9Q17 15 21 22H18Q15 16 18 9M6 24Q10 21 15 24T26 23Q22 28 16 26T6 24",
    "M3 20L6 6H24L29 20M11 6Q14 10 10 20M16 6V17M21 6Q19 12 23 20M3 25Q6 21 10 23Q16 19 22 23Q26 21 29 25Q22 31 3 25Z",
    "#226552","#34c1f2","Falls",
  ],
  "Coastal garden": [
    "M2 21Q2 12 13 11L28 13Q34 20 28 25Q24 29 15 29Q3 29 2 21",
    "M8 21Q8 15 18 15Q27 15 27 21Q23 26 16 25Q8 25 8 21",
    "M4 18Q9 13 14 14L12 16Q7 16 4 18M8 25L14 26L12 27Z",
    "M13 12Q2 13 2 21Q2 29 15 29T30 21Q30 17 27 15M10 18Q5 22 12 24M14 21L20 3M22 21L28 3M19 6H26M17 11H25M16 16H23",
    "#137359","#23cddd","Trench",
  ],
  "Garden walk": [
    "M14 29Q3 28 2 19Q9 18 14 25Q11 13 17 9L17 21Q23 16 30 19Q28 28 14 29",
    "M16 16Q6 20 5 13Q2 10 10 8Q9 1 15 2Q20 0 21 7Q29 4 28 11Q31 15 23 15Q22 21 16 16",
    "M6 22L13 27L10 26ZM19 26L26 21L23 25ZM15 11L21 7L22 9L14 13Z",
    "M16 16Q6 20 5 13Q3 10 10 8Q9 1 15 3Q20 1 21 7Q28 4 27 11Q30 15 23 15Q22 21 16 16ZM15 12L19 9M14 29Q4 28 3 20Q10 20 14 26V18M15 29Q26 29 29 20Q20 20 15 29Z",
    "#0b6a58","#ff5d77","Garden",
  ],
  "Forest hike": [
    "M1 27L10 10L14 16L21 4L31 27Z",
    "M15 26L21 4L31 27Z M2 6A3 3 0 1 0 8 6A3 3 0 1 0 2 6",
    "M7 27Q8 23 16 21Q24 19 19 16Q26 20 18 23Q14 24 13 27ZM18 12L21 6L24 13L21 11ZM5 23L10 14L8 21Z",
    "M2 27L10 11L14 17L21 5L30 27ZM10 27Q9 23 16 21Q24 19 19 16M5 3a2 2 0 1 1-.01 0",
    "#165345","#8fc647","Trail",
  ],
  "Market": [
    "M1 14H31V18H29L25 28H7L3 18H1ZM6 14Q2 8 8 7L12 8Q11 3 17 2Q21 6 19 10Q24 6 27 9L27 14Z",
    "M1 14H31V18H1ZM4 11a4 4 0 1 0 8 0a4 4 0 1 0-8 0M19 10a5 5 0 1 0 10 0a5 5 0 1 0-10 0",
    "M8 19H10L12 25H10ZM15 19H17V25H15ZM22 19H24L22 25H20ZM15 10L17 5L17 8Z",
    "M2 15H30L25 27H7ZM15 19V23M21 19L20 23M9 19L10 23M6 15Q2 7 9 7Q12 7 14 12Q11 5 17 3Q21 6 19 11Q20 5 26 8Q30 12 26 15",
    "#744029","#ff9b17","Market",
  ],
  "Lookout": [
    "M2 19L6 7H13L15 12H17L19 7H26L30 19Q31 28 23 28Q16 28 17 20H15Q16 28 9 28Q1 28 2 19",
    "M4 21a5 5 0 1 0 10 0a5 5 0 1 0-10 0M18 21a5 5 0 1 0 10 0a5 5 0 1 0-10 0M6 5L7 3H12L13 5ZM19 5L20 3H25L26 5Z",
    "M5 21Q5 17 10 17L8 20ZM19 21Q19 17 24 17L22 20ZM14 15H18V17H14Z",
    "M2 21a6 6 0 1 0 12 0a6 6 0 1 0-12 0M18 21a6 6 0 1 0 12 0a6 6 0 1 0-12 0M3 18L7 6H12L14 21M29 18L25 6H20L18 21M14 14H18",
    "#313b60","#53c9ee","Lookout",
  ],
  "Coastal lookout": [
    "M1 25L8 18L14 23L21 18L31 25L28 29H4Z",
    "M13 23Q14 14 5 8Q13 8 15 14Q12 6 19 2Q18 8 19 12Q22 6 29 6Q20 11 19 23Z M3 14a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 4a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0",
    "M7 24L11 25L13 24L18 25L25 24Q21 27 16 27Q11 27 7 24M16 21L17 15L18 21Z",
    "M2 26L8 19L14 23L21 19L30 26M14 23Q14 13 5 8Q12 8 14 12Q13 6 19 3Q18 8 19 12Q23 6 28 6Q20 12 19 20M5 14V15M24 14V15",
    "#333654","#10c5db","Blowhole",
  ],
  "studio-filter": [
    "M2 4H30V9L19 19V27L13 30V19L2 9Z",
    "M2 4H30V9H2Z",
    "M7 11H25L22 13H9Z",
    "M3 5H29V9L19 19V27L13 29V19L3 9ZM3 9H29",
    "#164765","#ff7624",
  ],
  "studio-locate": [
    "M2 14L30 2L18 30L14 18Z",
    "M14 18L30 2L18 30Z",
    "M8 14L24 7L14 16Z",
    "M3 14L29 3L18 29L14 18ZM14 18L28 4",
    "#195671","#e34633",
  ],
  "Accommodation": [
    "M2 7H6V17H27V13H30V27H27V23H6V27H2Z",
    "M8 15V11H13V15ZM15 15V9H24Q26 9 26 12V15Z",
    "M5 19H27V20H5Z",null,"#463d66","#ff9548","Stay",
  ],
  "Tours & activities": [
    "M6 3H9V29H6Z M2 28L10 25L18 29H2Z",
    "M9 4Q14 1 18 5Q23 8 29 5V18Q24 21 18 17Q14 14 9 17Z",
    "M11 6L16 5L14 8L16 10H11Z",null,"#3d3856","#e54841","Tours",
  ],
  "Airports": [
    "M3 16L13 10Q13 2 16 2T19 10L29 16V20L19 17L18 23L23 26V29L16 27L9 29V26L14 23L13 17L3 20Z",
    "M4 17L12 13V16L4 18ZM28 17L20 13V16L28 18Z",
    "M14 9Q16 6 18 9V10H14Z",null,"#153855","#58b9fc","Airport",
  ],
  "Banks & ATMs": [
    "M1 10L16 2L31 10V12H1ZM4 14H8V24H4ZM11 14H15V24H11ZM18 14H22V24H18ZM25 14H29V24H25Z",
    "M2 26H30V30H2Z",
    "M14 8A2 2 0 1 0 18 8A2 2 0 1 0 14 8",null,"#344866","#ebaa41","ATM",
  ],
  "Bus stops": [
    "M5 6Q5 3 10 3H22Q27 3 27 6V26H24V29H20V26H12V29H8V26H5Z",
    "M8 9H24V17H8Z",
    "M10 5H22V7H10ZM8 20H12V23H8ZM20 20H24V23H20ZM15 9H17V17H15Z",null,"#844629","#ecaa33","Bus",
  ],
  "Fuel stations": [
    "M3 4H20V14Q24 14 24 18V22Q24 25 26 24V12L22 7L24 5L29 10V24Q27 30 21 25V19Q21 17 20 17V27H22V29H1V27H3Z",
    "M6 7H17V15H6Z",
    "M9 12L13 9L16 12ZM8 19H15V21H8Z",null,"#ae4138","#6ae0de","Fuel",
  ],
  "Visitor information": [
    "M13 6a3.5 3.5 0 1 1 7 0a3.5 3.5 0 1 1-7 0",
    "M9 12H19V25H23V28H9V25H13V16H9Z",
    "",null,"#1a6aa0","#1a6aa0","Info",
  ],
  "Internet access": [
    "M1 10Q16 -3 31 10L28 13Q16 3 4 13ZM6 16Q16 7 26 16L23 19Q16 13 9 19Z",
    "M12 24a4 4 0 1 1 8 0a4 4 0 1 1-8 0",
    "",null,"#255ca8","#e96b2c","Wi-Fi",
  ],
  "Medical care": [
    "M3 10H10V5H22V10H29V27H3ZM13 10H19V7H13Z",
    "M3 12H29V27H3Z",
    "M14 14H18V17H22V21H18V24H14V21H10V17H14Z",null,"#2b6774","#db3954","Care",
  ],
  "Police stations": [
    "M3 6L16 2L29 6V14Q29 23 16 30Q3 23 3 14Z",
    "M7 9L16 6L25 9V14Q25 21 16 26Q7 21 7 14Z",
    "M16 9L18 13L23 14L19 17L20 21L16 19L12 21L13 17L9 14L14 13Z",null,"#192f50","#288ae3","Police",
  ],
  "Taxi stands": [
    "M3 16L7 8H25L29 16V25H27V28H22V25H10V28H5V25H3Z",
    "M11 6V3H21V6ZM3 16H29V23H3Z",
    "M8 14L10 10H22L24 14ZM5 18H10V21H5ZM22 18H27V21H22Z",null,"#463818","#ffb416","Taxi",
  ],
  "Public toilets": [
    "M3 10L5 22L8 16L11 22L13 10H16L13 26H10L8 21L6 26H3L0 10ZM30 13Q21 9 21 18T30 22V26Q17 29 17 18Q17 7 30 9Z",
    "M2 4H30V6H2Z",
    "",null,"#345386","#5292d3","WC",
  ],
  "Sports facilities": [
    "M4 25Q1 4 27 5Q30 26 4 28Z",
    "M5 20L7 16L14 25L11 26ZM17 7L21 6L27 13L25 17Z",
    "M10 18L19 11L20 14L12 21Z",null,"#ac4926","#f9ab62","Sport",
  ],
  "Other places": [
    "M5 13A11 11 0 1 1 27 13Q27 19 16 30Q5 19 5 13",
    "M9 13a7 7 0 1 0 14 0a7 7 0 1 0-14 0",
    "M13 13a3 3 0 1 0 6 0a3 3 0 1 0-6 0",null,"#992440","#fd6683","More",
  ],
};

// Twelve by twelve sprites for the level-map option. Coalesce contiguous
// pixels on each scanline so the SVG still consists of a handful of paths.
const sprites = {
  "Beach": "...aa....aa.|.....aa.aa..|...aAAAAAAa.|..aa..aB.aaa|.....aaB...a|.YY..a.B....|.YY...Bb....|......b.....|.....bB.....|...BBBBBB...|.BBWWWBBBBB.|HHHHHHHHHHHH",
  "Freshwater pool": "....WWWW....|...AAAAAA...|..AAaaaaAA..|.AAa....aAA.|.AA......AA.|.Aa......aA.|AA........AA|Aa..BBB...aA|aaBBWBBBBBaa|.BBBWBBWWBB.|..HHHBBHHH..|....HHHH....",
  "Culture": ".....YY.....|....BBBB....|...BBYBBB...|..BBYBBYBB..|.BBYBBBBYBB.|BBBBBBBBBBBB|aaaaaaaaaaaa|.A...AA...A.|.A...AA...A.|.A...AA...A.|AAAAAAAAAAAA|aaaaaaaaaaaa",
  "Ferry": ".....A......|.....ABBB...|.....A......|...WWWWWW...|..WWWWWWWW..|..WAAWWAAW..|..WWWWWWWW..|BBBBBBBBBBBB|.AAAAAAAAAA.|..aaaaaaaa..|HWWWHHHWWWHH|HHHHHWHHHHWW",
  "Volcanic heritage": "......W.....|.....WW.....|......W.....|............|....BBBB....|....BYBB....|...BBABBB...|...BAAAABA..|..AAAAAAaa..|.AAaAAAaaaa.|.AaaAAaaaaa.|aaaaaaaaaaaa",
  "Waterfall": ".AAAA.AAAAA.|AAAABBBBAAAA|AaABWBBaBAaA|aaABWBBWBAaa|aAABWBHWBaaA|AAABBBHHBAAA|..ABWBHWBAA.|..ABBBHWBAA.|..WWWBBWWBA.|.BWBBBBBWWB.|BBBBBHHHBBBB|..HHHHHHHH..",
  "Coastal garden": ".......Y..Y.|.......YYYY.|......Y..Y..|......YYYY..|....AAY..YA.|..AAAAYYYYYA|.AABBYBBYAaA|AABBYYBYYBAA|AABBYBBYBBAA|.aABBHHBBAa.|..aAAAAAAa..|....aaaa....",
  "Garden walk": "....BBB.....|....BYB..BB.|.BBBBBBBBBB.|.BBBBYYBBB..|...BBYYBBB..|..BBBYBYBB..|..BBB.BBB...|......AA....|Aa....A...AA|.AAa.AAAaAA.|..AAAAAAA...|....aaa.....",
  "Forest hike": ".......W....|.......WW...|.YY...WWWA..|.YY...WBBA..|.....BBBBAA.|...AABBABAA.|..AAABAABAAA|..AAAAAYBBaa|.AAaAAAYBAaa|.AaaAYYAAaaa|AaAaYAAaaaaa|aaYYYaaaaaaa",
  "Market": ".....A......|....aA..YY..|.BB.AA.YYB..|.BBBAAYYYBB.|.BBBAABB.BB.|BBBBBBBBBBBB|aAAAAAAAAAAa|.AYAAYAAYAA.|.AAYAAYAAYA.|..AYAAYAAY..|..AAAAAAAA..|...aaaaaa...",
  "Lookout": "..AAA..AAA..|..aaa..aaa..|..AAA..AAA..|..AAA..AAA..|.AAAAAAAAAA.|.AAaAYYAaAA.|AAAaAAAAaAAA|ABBBa..aBBBA|AWBBa..aWBBa|ABBBa..aBBBa|.aaa....aaa.|............",
  "Coastal lookout": "......B.....|.....BB.....|.B...BW...B.|..BB.BWB.BB.|...BBBBBBB..|.B..BWWB..B.|.....BWB....|.....BW.....|..A..BB.A...|.AAAABBaaaA.|AAaaAAaaaaAa|aaHHWHHWWWHH",
  "Accommodation": "............|............|.W..........|.W.WWW.BBBB.|.W.WWW.BBBBB|.WBBBBBBBBBB|.WAAAAAAAAAW|.WWWWWWWWWWW|.WW.......WW|.aa.......aa|............|............",
  "Tours & activities": "..Y.........|..WBBB......|..WBBBWBBBB.|..WBBBBBBBB.|..W...WBBBB.|..W.........|..W.........|..W.........|..W.........|..W.........|.AAA........|aaaaa.......",
  "Airports": ".....WW.....|.....WW.....|.....WW.....|....WAAW....|...WWWWW....|..WWWWWWWW..|.WWBWWWWBWW.|.BB..WW..BB.|.....WW.....|....WWWW....|...aabbAA...|............",
  "Banks & ATMs": ".....YY.....|....YYYY....|..YYYYYYYY..|WWWWWWWWWWWW|aaaaaaaaaaaa|.WW..WW..WW.|.WW..WW..WW.|.WW..WW..WW.|.WW..WW..WW.|.WW..WW..WW.|BBBBBBBBBBBB|AAAAAAAAAAAA",
  "Bus stops": "...BBBBBB...|.BBWWWWWWBB.|.BBBBBBBBBB.|.BHHHBBHHHB.|.BHHHBBHHHB.|.BWWWBBWWWB.|.BBBBBBBBBB.|.BWWBAABWWB.|.BAAAAAAAAA.|.AAAAAAAAAA.|..aa....aa..|............",
  "Fuel stations": "..BBBBBBB...|..BWWWWWB.Y.|..BHHHHHB.YY|..BHHHHHB..Y|..BWWWWWB..Y|..BBBBBBBA.Y|..BAAAABB.AY|..BAAAABB.AY|..BBBBBBB..Y|..AAAAAAA...|.AAAAAAAAA..|............",
  "Visitor information": ".....YY.....|.....YY.....|............|...WWWWW....|....aWWW....|.....WWW....|.....WWW....|.....WWW....|.....WWW....|.....WWW....|...WWWWWWW..|...aaaaaaa..",
  "Internet access": "............|....WWWW....|..WWWWWWWW..|.WW......WW.|W...HHHH...W|...HHHHHH...|..HH....HH..|.....YY.....|....YYYY....|.....YY.....|............|............",
  "Medical care": "....AAAA....|...AA..AA...|.AAAAAAAAAA.|BBBBBBBBBBBB|BBBBBWWBBBBB|BBBBBWWBBBBB|BBBWWWWWWBBB|BBBWWWWWWBBB|BBBBBWWBBBBB|BBBBBWWBBBBB|.bbbbbbbbbb.|............",
  "Police stations": ".....YY.....|...YYYYYY...|.YYBBBBBBYY.|.YBBBWBBBBY.|.YBBWWBBBBY.|.YBWWWWWWBY.|.YBBWWWWBBY.|.YBBWBBWBBY.|..YBBBBBBY..|...YBBBBY...|....YYYY....|.....YY.....",
  "Other places": "....BBBB....|...BBBBBB...|..BBWWWWBB..|..BWWAAWWB..|..BWWAAWWB..|..BBWWWWBB..|..BBBBBBBB..|...BBBBBB...|....BBBB....|.....BB.....|.....aa.....|............",
  "Taxi stands": "............|....YYYY....|..BBBBBBBB..|..BHHBBHHB..|.BBHHBBHHBB.|BBBBBBBBBBBB|BWWBAAAABWWB|BBBBBBBBBBBB|AAAAAAAAAAAA|.aa......aa.|............|............",
  "Public toilets": "............|............|W....W..HHHH|W....W.HH...|W....W.HH...|W.WW.W.HH...|W.WW.W.HH...|WW..WW.HH...|WW..WW..HHHH|............|.YYYYYYYYYY.|............",
  "Sports facilities": "............|......AAAAAA|....AWWAAAAA|...AAAWWAAAA|..AAAAAWWAAA|.AAAAWWAWWAA|.AWWWWAAAWA.|.AAWWAAAAAA.|.AAAWWAAAA..|.AAAAWWAA...|.AAAAAA.....|............",
  "studio-filter": "WWWWWWWWWWWW|BBBBBBBBBBBB|.AAAAAAAAAA.|..AAAAAAAA..|...AAAAAA...|....AAAA....|....AAAA....|....AAAA....|....AAA.....|....AA......|............|............",
  "studio-locate": "..........AA|........AABA|.......AABBA|.....AAABBBA|...AAAABBBA.|.AAAAABBBBA.|AAWWABBBBA..|...AABBBA...|....ABBBA...|.....ABA....|.....AA.....|.....A......",
};
function sprite(rows, ink, accent) {
  const colors = {A:ink, a:"#2f2a47", B:accent, b:"#b0442a", W:"#fffce8", Y:"#ffd733", H:"#168dce"};
  const runs = {};
  rows.split("|").forEach((row,y) => {
    for (const run of row.matchAll(/([A-Za-z])\1*/g)) {
      const c = run[1];
      runs[c] = (runs[c] || "") + `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}Z`;
    }
  });
  const paths = Object.entries(runs).map(([c,d]) => `<path fill="${colors[c]}" d="${d}"/>`).join("");
  return `<svg viewBox="-1 -1 14 14" width="32" height="32" aria-hidden="true" shape-rendering="crispEdges">
    <path stroke="#16152f" fill="none" stroke-width="1.6" d="${Object.values(runs).join("")}"/>${paths}</svg>`;
}

const styles = new Map(STUDIO_MARKERS.map(s => [s.id, s]));
const cache = new Map();
const path = (d, fill, attrs = "") => d ? `<path fill="${fill}" d="${d}" ${attrs}/>` : "";
const circle = (r,fill,stroke="none",width=1) =>
  `<circle cx="20" cy="20" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const repeat = (count, shape) => Array.from({length:count}, (_,i) =>
  `<g transform="rotate(${i*360/count} 20 20)">${shape}</g>`).join("");

function glyph(type, {id,ink,paper}) {
  const [base, accent, light, line, pigment, sun] = art[type];
  if (id === "pin-pennant" || id === "pin-signal") {
    const drawing = line ? path(line,"none") :
      `<g transform="scale(1.3333)">${visitorServices[type]}</g>`;
    return `<g fill="none" stroke="currentColor" color="${ink}" stroke-width="${line?2.65:2}" stroke-linecap="round" stroke-linejoin="round">${drawing}</g>`;
  }
  if (id === "pin-arcade") return sprite(sprites[type], type.startsWith("studio-") ? ink : pigment, sun);
  function layer(ground, second, gleam) {
    const body = path(base,ground,'fill-rule="evenodd"') + path(accent,second) + path(light,gleam);
    if (type !== "Coastal garden") return body;
    const ladder = "M14 21L20 3M22 21L28 3M19 6H26M17 11H25M16 16H23";
    const sticker = id === "pin-sticker";
    return body + path(ladder,"none",`stroke="${sticker ? "#19344b" : gleam}" stroke-width="4" stroke-linecap="round"`)
      + path(ladder,"none",`stroke="${sticker ? "#ffb74c" : ground}" stroke-width="2.3" stroke-linecap="round"`);
  }
  if (id === "pin-sticker") {
    const underlay = base + accent + (type === "Coastal garden" ? "M14 21L20 3L28 3L22 21Z" : "");
    return `<g stroke-linejoin="round" stroke-linecap="round">
      <path d="${underlay}" fill="#fff" stroke="#fff" stroke-width="7.5"/>
      <path d="${underlay}" fill="#19344b" stroke="#19344b" stroke-width="3.3"/>
      ${layer(pigment, sun, "#fffee7")}</g>`;
  }
  if (id === "pin-prism") return layer(ink,"#136592","#e7ffff");
  if (id === "pin-stamp") return layer(ink,"#bf552b",paper);
  if (id === "pin-mariner") return layer(ink,"#e2a962",paper);
  if (id === "pin-blossom") return layer(ink,"#a14129",paper);
  if (id === "pin-ivory") return layer(ink,"#18715a",paper);
  return layer(ink,ink,paper);
}

// Keep frames and symbols separate. Only the map pins get the frame;
// the matching filter and location controls have their own button shape.
const outline = 'stroke="#fff9ea" stroke-width="1.6"';
const frames = {
  "pin-ivory": {
    box:[7.6,4.6,24.8],
    back:path("M20 39C16 34 3.5 27 3.5 17A16.5 16.5 0 1 1 36.5 17C36.5 27 24 34 20 39Z","#ebcb8d",'stroke="#193b35" stroke-width="1.5"')
      +path("M20 37C15 31 4.5 26 4.5 17A15.5 15.5 0 1 1 35.5 17C35.5 26 25 31 20 37Z","var(--porcelain,#fff6db)")
      +'<circle cx="20" cy="17" r="14.5" fill="none" stroke="#ba8950" stroke-width=".65"/>'
      +path("M6 17A14 14 0 0 1 19 3","none",'stroke="#fffef9" stroke-width="1.4"'),
  },
  "pin-pennant": {
    box:[9,9.5,22],
    back:path("M3 4L20 1L37 4V21Q35 32 20 39Q5 32 3 21Z","var(--red,#c31134)",outline)
      +path("M4 5L20 2L36 5V10L20 7L4 10Z","#0d367a")
      +path("M8 5L9.8 6.4L8 8L6.2 6.4ZM20 3L22 5L20 7L18 5ZM32 5L33.8 6.4L32 8L30.2 6.4ZM11 30L20 34L29 30L20 36Z","#fffdf2"),
  },
  "pin-sticker": {box:[3.5,3.5,33]},
  "pin-prism": {
    box:[8.7,8.7,22.6],
    back:path("M13 1H27L39 14V26L27 39H13L1 26V14Z","var(--ice,#96fcf2)",'stroke="#103451" stroke-width="1.4"')
      +path("M1 14L13 1L7 16L1 26ZM13 1L27 1L20 6ZM27 1L39 14L33 16Z","#ecffff")
      +path("M1 26L7 16L13 39ZM27 1L33 16L39 26L39 14ZM13 39L20 34L27 39Z","#009bc8")
      +path("M39 26L33 16L27 39ZM13 39L7 16L20 34Z","#47cfda")
      +path("M27 1L33 16L20 6M20 34L33 16L27 39","#5ceaea")
      +path("M13 1L7 16L20 6Z","#c6fffb")
      +path("M13 1H27L39 14V26L27 39H13L1 26V14Z","none",'stroke="#dfffff" stroke-width="1.35"'),
  },
  "pin-mariner": {
    box:[9,9,22],
    back:circle(19,"#684322","#ffe097",1.5)+circle(17.5,"var(--dial,#122c45)","#eaac55",1)
      +'<circle cx="20" cy="20" r="16" fill="none" stroke="#f4c578" pathLength="16" stroke-dasharray=".2 .8" stroke-dashoffset=".1" stroke-width="2"/>'
      +repeat(4,path("M17 3L20 .1L23 3L20 7Z","#ffda80")+path("M20 .1L23 3L20 7Z","#b1773c"))
      +circle(13.4,"none","#b88948",.65),
  },
  "pin-transit": {
    box:[9,.8,22],
    back:'<rect x="1" y=".5" width="38" height="35" rx="6.5" fill="var(--tile,#fff)" stroke="#101b29" stroke-width="1.3"/>'
      +path("M1 22H39V29Q39 36 32 36H24L20 40L16 36H8Q1 36 1 29Z","#101b29"),
  },
  "pin-stamp": {
    box:[6.7,6.5,26.6],
    back:'<rect x="4" y="4" width="32" height="32" fill="var(--stock,#fff1d0)"/>'
      +'<rect x="3.5" y="3.5" width="33" height="33" fill="none" stroke="var(--stock,#fff1d0)" stroke-width="6" stroke-dasharray="3.7 1" />'
      +'<rect x="5.5" y="5.5" width="29" height="29" fill="none" stroke="#ad542c" stroke-width="1.1"/>'
      +path("M8 9H32M8 12H32M8 15H32M8 18H32M8 21H32M8 24H32M8 27H32M8 30H32","none",'stroke="#cf8944" stroke-width=".65" opacity=".5"'),
  },
  "pin-arcade": {box:[1,1,38]},
  "pin-signal": {
    box:[9.5,9.5,21],
    back:circle(16,"var(--scope,#051c2a)","#53dfdf",1)
      +path("M2 12V7L7 2H12M28 2H33L38 7V12M38 28V33L33 38H28M12 38H7L2 33V28","none",'stroke="#041c2b" stroke-width="4"')
      +path("M2 12V7L7 2H12M28 2H33L38 7V12M38 28V33L33 38H28M12 38H7L2 33V28","none",'stroke="#95fff3" stroke-width="1.7"')
      +path("M20 2V6M20 34V38M2 20H6M34 20H38","none",'stroke="#e7fffe" stroke-width="1.5"'),
  },
  "pin-blossom": {
    box:[9.7,9.7,20.6],
    back:repeat(5,path("M18 23Q7 14 13 4Q18 -2 26 3Q31 10 18 23","var(--petal,#fff9ec)",'stroke="#72301a" stroke-width="1"')
      +path("M19 21Q11 12 16 5Q14 12 24 17Z","#ffce5c"))
      +circle(12.4,"#ffdc75","#ea9830",1),
  },
};

function render(type, style) {
  const {id} = style;
  if (!frames[id]) return naturalMarker(type, style, art[type]);
  const glyphBody = glyph(type,style);
  const action = type === "studio-filter" || type === "studio-locate";
  const {back, box:[x,y,w]} = frames[id];
  const sign = id === "pin-transit" && !action ?
    `<text x="20" y="31.7" text-anchor="middle" fill="white" font-family="Inter, sans-serif" font-size="7.7" font-weight="700" translate="no">${art[type][6]}</text>` : "";
  const inside = action ? glyphBody :
    (back || "") + `<g transform="translate(${x} ${y}) scale(${w/32})">${glyphBody}</g>` + sign;
  const size = action ? 24 : 36;
  const viewBox = !action ? "0 0 40 40" : id === "pin-sticker" ? "-2 -2 36 36" : "0 0 32 32";
  return `<svg aria-hidden="true" focusable="false" class="studio-symbol" width="${size}" height="${size}" viewBox="${viewBox}">${inside}</svg>`;
}

export function studioMarker(type, styleId) {
  const style = styles.get(styleId) || STUDIO_MARKERS[0];
  if (!Object.hasOwn(art,type)) type = "Other places";
  const key = style.id + ":" + type;
  if (!cache.has(key)) cache.set(key,render(type,style));
  return cache.get(key);
}
