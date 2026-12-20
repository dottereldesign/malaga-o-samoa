# Guide reference recheck

Checked 21 December 2026, New Zealand time.

The original audit recorded 19 successful requests, 22 HTTP 403 responses and two timeouts across 43 unique URLs. Three links changed. I retested all 43 current destinations. 30 articles opened in Chromium, five downloads returned PDF content, and eight more articles opened in Chrome on the Samsung. I checked the page titles or headings and response codes. This covers the original guide references, separate from accommodation contact research.

## Replaced links

Each new URL returned HTTP 200 to an ordinary request from the audit workstation. I checked the returned HTML or PDF for the intended article. A successful check here cannot guarantee access from every network.

| Guide entry | Original check | Replacement and evidence |
| --- | --- | --- |
| Handbook, independence | [NPS alternate host](https://home.nps.gov/npsa/learn/historyculture/history-and-the-islands-of-samoa.htm) timed out and later returned 500. | [National Park Service](https://www.nps.gov/npsa/learn/historyculture/history-and-the-islands-of-samoa.htm) serves the same history on its main host. The article covers the independence movement and 1962. |
| History, around 1200 CE | The [DOI](https://doi.org/10.1073/pnas.1406165111) redirected to a publisher challenge. | [PubMed Central](https://pmc.ncbi.nlm.nih.gov/articles/PMC4115531/) serves the same full PNAS paper. The DOI matches and the discussion dates Tutuila’s specialist workshops to about 1200 CE. An indexed copy also showed a browser check, so availability may vary. |
| History, about 1100–1400 CE | The [Samoa Digital Library PDF](https://www.sadil.ws/bitstream/handle/123456789/4598/Archaeology_in_Samoa_The_Pulemelei_Inves.pdf?sequence=1) timed out twice. The indexed volume contains the original excavation reports. | [Helene Martinsson-Wallin’s account in Uppsala University’s archive](https://www.diva-portal.org/smash/get/diva2%3A926766/FULLTEXT01.pdf#page=9) discusses the excavations and the timing of the stone platform on printed page 253, PDF page 9. The guide now credits the author of this account. |

The [University of Hawaiʻi at Hilo catalogue](https://hilo.hawaii.edu/maunakea/library/ref/1727) separately supports the connection between Tutuila and Mangaia. The [Samoa report archived by the UN](https://digitallibrary.un.org/record/582293/files/CRC_C_WSM_1-EN.pdf#page=19) covers the 1997 name change.

## Samoa Tourism Authority

All 21 URLs below returned 403 in the original automated check. The listed subjects matched the indexed articles. On a live retest, 20 opened with HTTP 200 and the expected headings in desktop Chromium. Papapapaitai Falls was rate limited, then opened with HTTP 200 and the expected heading on the Samsung. The guide retains the official addresses.

| Official page | Content checked | Used by |
| --- | --- | --- |
| [Saleaula lava field](https://www.samoa.travel/plan-book/activities/saleaula-lava-field) | Eruption and visitor site | History 1905–1911, Saleaula Lava Field |
| [Samoan history](https://www.samoa.travel/discover/our-history/) | Historical overview | History 1 January 1962 |
| [Samoa Cultural Village](https://www.samoa.travel/plan-book/activities/samoa-cultural-village/) | Apia demonstrations | History Today, Apia Cultural Village |
| [Cultural protocols](https://www.samoa.travel/samoa-travel-advice/cultural-protocols/) | Village and house etiquette | Handbook |
| [Cash and banks](https://www.samoa.travel/samoa-travel-advice/currency-banks/) | Currency and payment advice | Handbook |
| [Ferry information](https://www.samoa.travel/plan-book/getting-around-samoa/ferry-information/) | Travel between the islands | Handbook, Mulifanua Wharf, Salelologa Wharf |
| [The islands of Samoa](https://www.samoa.travel/discover/the-islands-of-samoa/) | Island profiles | Handbook |
| [Samoan fales](https://www.samoa.travel/samoa-travel-blog/your-guide-to-samoan-fales/) | Beach accommodation and architecture | Handbook, Lalomanu |
| [Lalomanu Beach](https://www.samoa.travel/plan-book/activities/lalomanu-beach/) | Beach location and facilities | Lalomanu |
| [Taufua Beach Fales](https://www.samoa.travel/plan-book/samoa-accommodation/taufua-beach-fales/) | Lalomanu accommodation | Lalomanu |
| [Piula Cave Pool](https://www.samoa.travel/plan-book/activities/piula-fatumea-cave-pool/) | Freshwater spring and visitor rules | Piula Cave Pool |
| [Savaiʻi](https://www.samoa.travel/discover/the-islands-of-samoa/savaii-island/) | Island and coastal road | Salelologa Wharf |
| [Taking the ferry to Savaiʻi](https://www.samoa.travel/samoa-travel-advice/taking-the-ferry-to-savaii/) | Ferry crossing | Salelologa Wharf |
| [Taking a bus](https://www.samoa.travel/plan-book/getting-around-samoa/taking-a-bus/) | Bus travel and fares | Salelologa Wharf, Bus routes and fares |
| [Afu Aau / Olemoe Falls](https://www.samoa.travel/plan-book/activities/afu-aau-fallsolemoe-falls/) | Waterfall on Savaiʻi | Afu Aau Falls |
| [To Sua Ocean Trench](https://www.samoa.travel/plan-book/activities/to-sua-ocean-trench/) | South coast of Upolu | To Sua Ocean Trench |
| [Vailima National Reserve](https://www.samoa.travel/plan-book/activities/vailima-national-reserve/) | Reserve and grounds | Vailima Botanical Gardens |
| [Mount Vaea](https://www.samoa.travel/plan-book/activities/mt-vaea/) | Walking track | Mount Vaea |
| [Fugalei market](https://www.samoa.travel/plan-book/activities/fugalei-fresh-produce-market/) | Fresh produce in Apia | Fugalei Produce Market |
| [Waterfalls in Samoa](https://www.samoa.travel/experience/places-to-explore/waterfalls/) | Waterfall guide | Papapapaitai Falls |
| [Papapapaitai Falls](https://www.samoa.travel/plan-book/activities/papapapaitai-tiavi-falls/) | Cross Island Road viewpoint | Papapapaitai Falls |

## Browser differences

The Samsung also returned HTTP 200 and the intended article titles for the four NZ History pages, Te Ara’s history and migration page, UNESCO’s fine mat page and the PubMed Central article linked above. Desktop automation had seen browser checks or incomplete content on those pages. A successful response code alone can miss a challenge page.

## Transport and car hire

In a separate browser check, all seven trip source links opened with matching content. The old operator website for Samoa Car Rentals returned 200 but served advertising. The phone and the [Samoa Tourism Authority listing](https://www.samoa.travel/plan-book/activities/samoa-car-rentals) are now the contact routes. No reservation was submitted.

## Future checks

Keep response codes separate from content checks. Record the final URL after redirects and confirm the subject in the article itself. Treat a challenge page, a timeout or a 403 as inconclusive until a person can check the link in a normal browser. Recheck fees and operating hours separately before publishing changes to those details.
