/**
 * Plain-English examples for SI search: rotated in the search box placeholder
 * and the tips row, and listed with what SI looks for in the Search tips popup.
 */
export interface SiExample {
  /** Short lead shown before the example in the rotating tips row. */
  lead: string;
  query: string;
  looksFor: { label: string; value: string }[];
}

export const SI_EXAMPLES: SiExample[] = [
  {
    lead: "Describe what you need in plain English:",
    query: "Entropy datasets, 2019 to 2023, by Jack Smith or Jane Doe",
    looksFor: [
      { label: "Topic", value: "entropy" },
      { label: "Type", value: "Datasets" },
      { label: "Years", value: "2019 – 2023" },
      { label: "Author", value: "Jack Smith, Jane Doe" },
    ],
  },
  {
    lead: "Name the kind of resource you want:",
    query: "Reference data for gallium",
    looksFor: [
      { label: "Topic", value: "gallium" },
      { label: "Type", value: "Standard Reference Data" },
    ],
  },
  {
    lead: "Want the newest first? Just say so:",
    query: "Recent publications on machine learning in materials science",
    looksFor: [
      { label: "Topic", value: "machine learning, materials science" },
      { label: "Type", value: "Publications" },
      { label: "Sorted by", value: "Most recent" },
    ],
  },
  {
    lead: "Describe the task, not the keywords:",
    query: "Data for analyzing X-ray diffraction",
    looksFor: [
      { label: "Topic", value: "X-ray diffraction" },
      { label: "Type", value: "Datasets" },
    ],
  },
  {
    lead: "Add a time range in your own words:",
    query: "Standard reference materials for steel published since 2022",
    looksFor: [
      { label: "Topic", value: "steel" },
      { label: "Type", value: "Reference materials" },
      { label: "Years", value: "2022 onward" },
    ],
  },
];
