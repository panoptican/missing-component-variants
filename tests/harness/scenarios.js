// Fake documents for the harness. Each scenario returns the pages of a file.
// They are small on purpose: every node exists to reproduce one behavior.
(function () {
  const b = window.FakeFigma.builders;

  function sets() {
    return {
      badge: b.componentSet("Badge", [
        { Size: "md", Type: "Badge" },
        { Size: "md", Type: "Pill" },
        { Size: "sm", Type: "Badge" }
      ]),
      tableCell: b.componentSet("Table cell", [
        { Type: "Text", State: "Default" },
        { Type: "Text", State: "Hover" },
        { Type: "Number", State: "Default" }
      ]),
      cta: b.componentSet("CTA", [
        { Style: "Primary" },
        { Style: "Secondary" }
      ])
    };
  }

  const scenarios = {
    // Six missing variant occurrences on "WIP" (Table cell 3, Badge 2, CTA 1)
    // and one more on "Archive". The Table frame comes first on the page, so
    // the first occurrence a scan meets is not the first in the sorted list.
    basic() {
      const s = sets();
      const badgeOrphan = b.orphanVariant("Badge/sm/Pill");
      const cellOrphan = b.orphanVariant("Table cell/Number/Hover");
      // One more value than CTA has properties: "Large" belonged to a
      // property that no longer exists.
      const ctaOrphan = b.orphanVariant("CTA/Ghost/Large");

      const wip = b.page("WIP", [
        b.frame("Table", [
          b.instance("Cell 1", { main: cellOrphan }),
          b.instance("Cell 2", { main: cellOrphan }),
          b.instance("Cell 3", { main: cellOrphan })
        ]),
        b.frame("Card", [
          b.instance("Badge", { main: badgeOrphan, nested: 1, layers: 2 }),
          b.instance("Healthy badge", { main: s.badge.children[1], nested: 2 }),
          b.text("Label"),
          b.rectangle("Divider"),
          b.instance("CTA", { main: ctaOrphan }),
          b.instance("Lost icon", { missingMain: true }),
          b.instance("Contact form", { main: b.remoteComponent("Contact page header/Form") })
        ]),
        b.instance("Loose badge", { main: badgeOrphan })
      ]);
      const archive = b.page("Archive", [
        b.frame("Old card", [
          b.instance("Archived badge", { main: badgeOrphan })
        ])
      ]);
      const components = b.page("Components", [s.badge, s.tableCell, s.cta]);
      return [wip, archive, components];
    },

    // One group of 45 occurrences, which the results list splits into
    // subgroups, plus a single Badge.
    large() {
      const s = sets();
      const cellOrphan = b.orphanVariant("Table cell/Number/Hover");
      const cells = [];
      for (let index = 1; index <= 45; index += 1) {
        cells.push(b.instance(`Cell ${index}`, { main: cellOrphan }));
      }
      const wip = b.page("WIP", [
        b.frame("Column", cells),
        b.frame("Card", [
          b.instance("Badge", { main: b.orphanVariant("Badge/sm/Pill") })
        ])
      ]);
      return [wip, b.page("Components", [s.badge, s.tableCell, s.cta])];
    },

    // Shaped like two sets in the reference file. "Table cell" lost its Text
    // variants and a property, so its orphans carry three values for a set
    // with two properties, and only "Default" still exists. "Table header
    // cell" has two properties with the same values.
    reference() {
      const tableCell = b.componentSet("Table cell", [
        { Type: "File type icon", State: "Hover/selected" },
        { Type: "File type icon", State: "Default" }
      ]);
      const headerCell = b.componentSet("Table header cell", [
        { Text: "False", Checkbox: "False" },
        { Text: "True", Checkbox: "False" },
        { Text: "True", Checkbox: "True" }
      ]);
      // Two properties with the same values, where every Disabled=True
      // variant has been deleted: "True" now exists only under Has icon.
      const toggle = b.componentSet("Toggle", [
        { "Has icon": "True", Disabled: "False" },
        { "Has icon": "False", Disabled: "False" }
      ]);
      // The deleted variant's name lists Kind before Size; the set now
      // defines Size first.
      const chip = b.componentSet("Chip", [
        { Size: "sm", Kind: "Solid" },
        { Size: "md", Kind: "Outline" },
        { Size: "md", Kind: "Solid" }
      ]);
      const wip = b.page("WIP", [
        b.frame("Column", [
          b.instance("Cell", { main: b.orphanVariant("Table cell/Text/md/Default") }),
          b.instance("Header", { main: b.orphanVariant("Table header cell/False/True") }),
          b.instance("Switch", { main: b.orphanVariant("Toggle/False/True") }),
          b.instance("Tag", { main: b.orphanVariant("Chip/Outline/sm") })
        ])
      ]);
      return [wip, b.page("Table", [tableCell, headerCell, toggle, chip])];
    },

    // Seven identical occurrences in one frame, of a set with sixteen
    // variants. Only "Brand Heading" is gone: the Size and Breakpoint the
    // deleted variant had still exist, so two candidates keep both and the
    // other fourteen change at least one.
    manyVariants() {
      const variants = [];
      for (const type of ["Heading", "Paragraph"]) {
        for (const size of ["sm", "md", "lg", "xl"]) {
          for (const breakpoint of ["Desktop", "Mobile"]) {
            variants.push({ Type: type, Size: size, Breakpoint: breakpoint });
          }
        }
      }
      const textBlocks = b.componentSet("Text blocks", variants);
      const orphan = b.orphanVariant("Text blocks/Brand Heading/sm/Desktop");
      const blocks = [];
      for (let index = 0; index < 7; index += 1) {
        blocks.push(b.instance("Text blocks", { main: orphan }));
      }
      const home = b.page("Home", [b.frame("Body", blocks)]);
      return [home, b.page("Components", [textBlocks])];
    },

    // A file organized the way design files often are: pages grouped under
    // empty pages that Figma draws as dividers. "***" carries Figma's divider
    // flag. The first "---" is empty but has no flag, so it is a divider by
    // its name alone. The last "---" has a frame on it, so it is a real page.
    manyPages() {
      const s = sets();
      const home = b.page("Home", [
        b.frame("Hero", [b.instance("Badge", { main: b.orphanVariant("Badge/sm/Pill") })])
      ]);
      return [
        b.page("Index", []),
        b.page("---", []),
        b.page("Templates", []),
        home,
        b.page("Pricing", []),
        b.page("Work in progress", []),
        b.page("***", [], { divider: true }),
        b.page("Tokens", []),
        b.page("Brand assets", []),
        b.page("Icons", []),
        b.page("---", [b.frame("Notes", [])]),
        b.page("Components", [s.badge, s.tableCell, s.cta])
      ];
    },

    // A missing variant occurrence nested inside a healthy instance. A scan
    // skips it there, unless the user selects it directly.
    nested() {
      const s = sets();
      const wip = b.page("WIP", [
        b.frame("Panel", [
          b.instance("Outer", { main: s.cta.children[0], inside: [{ name: "Inner", main: b.orphanVariant("Badge/sm/Pill") }] })
        ])
      ]);
      return [wip, b.page("Components", [s.badge, s.tableCell, s.cta])];
    },

    // A component set whose own name contains a slash, next to a set named
    // like its first segment.
    slash() {
      const buttons = b.componentSet("Buttons", [{ Kind: "Icon" }, { Kind: "Text" }]);
      const button = b.componentSet("Buttons/Button", [
        { Kind: "Primary", Size: "Large" },
        { Kind: "Primary", Size: "Small" }
      ]);
      const wip = b.page("WIP", [
        b.frame("Toolbar", [
          b.instance("Save", { main: b.orphanVariant("Buttons/Button/Secondary/Large") })
        ])
      ]);
      return [wip, b.page("Components", [buttons, button])];
    },

    // An orphan name that two sets could explain. "Button/Icon/XL" is set
    // "Button/Icon" with one value, or set "Button" with two; only "Button"
    // has as many variant properties as the split has values.
    slashAmbiguous() {
      const button = b.componentSet("Button", [
        { Type: "Text", Size: "MD" },
        { Type: "Icon", Size: "MD" }
      ]);
      const buttonIcon = b.componentSet("Button/Icon", [
        { Size: "MD", State: "Default" },
        { Size: "XL", State: "Hover" }
      ]);
      const wip = b.page("WIP", [
        b.frame("Toolbar", [
          b.instance("Close", { main: b.orphanVariant("Button/Icon/XL") })
        ])
      ]);
      return [wip, b.page("Components", [button, buttonIcon])];
    },

    // Two distinct bulk swap sets inside one component set ("Text blocks"):
    // three sm instances and two md instances missing "Brand Heading", where
    // Size=sm and Size=md still exist in the set so only the Size chip tells
    // rows of the two sets apart. Also includes a singleton Badge occurrence.
    bulkSets() {
      const s = sets();
      const variants = [];
      for (const type of ["Heading", "Paragraph"]) {
        for (const size of ["sm", "md", "lg"]) {
          for (const breakpoint of ["Desktop", "Mobile"]) {
            variants.push({ Type: type, Size: size, Breakpoint: breakpoint });
          }
        }
      }
      const textBlocks = b.componentSet("Text blocks", variants);
      const smOrphan = b.orphanVariant("Text blocks/Brand Heading/sm/Desktop");
      const mdOrphan = b.orphanVariant("Text blocks/Brand Heading/md/Desktop");
      const wip = b.page("WIP", [
        b.frame("Hero", [
          b.instance("Hero sm 1", { main: smOrphan }),
          b.instance("Hero sm 2", { main: smOrphan }),
          b.instance("Hero sm 3", { main: smOrphan }),
          b.instance("Hero md 1", { main: mdOrphan }),
          b.instance("Hero md 2", { main: mdOrphan })
        ]),
        b.frame("Footer", [
          b.instance("Footer badge", { main: b.orphanVariant("Badge/sm/Pill") })
        ])
      ]);
      return [wip, b.page("Components", [textBlocks, s.badge, s.tableCell, s.cta])];
    },

    // The redundancy redesign's example: seven instances still named after
    // their set, all in one frame, from two deleted variants (three "sm" and
    // four "md") that sit interleaved in the document. One of them is nested
    // two frames deeper than the rest.
    interleavedSets() {
      const variants = [];
      for (const type of ["Heading", "Paragraph"]) {
        for (const size of ["sm", "md", "lg"]) {
          for (const breakpoint of ["Desktop", "Mobile"]) {
            variants.push({ Type: type, Size: size, Breakpoint: breakpoint });
          }
        }
      }
      const textBlocks = b.componentSet("Text blocks", variants);
      const smOrphan = b.orphanVariant("Text blocks/Brand Heading/sm/Desktop");
      const mdOrphan = b.orphanVariant("Text blocks/Brand Heading/md/Desktop");
      const block = (orphan) => b.instance("Text blocks", { main: orphan });
      const page = b.page("Advisor Central", [
        b.frame("Body", [
          block(smOrphan),
          block(mdOrphan),
          block(mdOrphan),
          block(smOrphan),
          block(smOrphan),
          block(mdOrphan),
          block(mdOrphan)
        ])
      ]);
      return [page, b.page("Components", [textBlocks])];
    },

    // One occurrence inside frames the list does not name: the list shows the
    // page and the nearest frame, and two more frames lie between them.
    nestedFrames() {
      const s = sets();
      const page = b.page("WIP", [
        b.frame("Hero Card", [
          b.frame("Intro Wrapper", [
            b.frame("Body", [b.instance("Badge", { main: b.orphanVariant("Badge/sm/Pill") })])
          ])
        ])
      ]);
      return [page, b.page("Components", [s.badge, s.tableCell, s.cta])];
    }
  };

  // Instances the scan cannot list, for browsing the excluded footer. Three
  // instances of "Icon", a set whose errors stop its variants from being
  // read, one on another page; one whose main component is gone; and
  // deleted variants of sets this file does not have. Two missing variants
  // keep the queue from being empty.
  scenarios.excluded = function () {
    const s = sets();
    const icon = b.componentSet("Icon", [{ Glyph: "Arrow" }, { Glyph: "Close" }]);
    const avatar = b.orphanVariant("Avatar/lg/Round");
    const wip = b.page("WIP", [
      b.frame("Toolbar", [
        b.instance("Back", { main: icon.children[0], missingMain: true }),
        b.instance("Dismiss", { main: icon.children[1], missingMain: true }),
        b.instance("Lost icon", { missingMain: true })
      ]),
      b.frame("Profile", [
        b.instance("Avatar", { main: avatar }),
        b.instance("Avatar small", { main: avatar }),
        b.instance("Chip", { main: b.orphanVariant("Chip/sm") }),
        b.instance("Badge", { main: b.orphanVariant("Badge/sm/Pill") }),
        b.instance("CTA", { main: b.orphanVariant("CTA/Ghost") }),
        b.instance("Healthy badge", { main: s.badge.children[0] })
      ])
    ]);
    const archive = b.page("Archive", [
      b.frame("Old toolbar", [b.instance("Old back", { main: icon.children[0], missingMain: true })])
    ]);
    return [wip, archive, b.page("Components", [s.badge, s.tableCell, s.cta, icon])];
  };

  // More excluded instances under one reason than the list opens at once:
  // 30 of "Icon" and 15 whose main component is gone.
  scenarios.manyExcluded = function () {
    const s = sets();
    const icon = b.componentSet("Icon", [{ Glyph: "Arrow" }, { Glyph: "Close" }]);
    const layers = [];
    for (let index = 1; index <= 30; index += 1) {
      layers.push(b.instance(`Icon ${index}`, { main: icon.children[0], missingMain: true }));
    }
    for (let index = 1; index <= 15; index += 1) {
      layers.push(b.instance(`Lost ${index}`, { missingMain: true }));
    }
    layers.push(b.instance("Badge", { main: b.orphanVariant("Badge/sm/Pill") }));
    return [b.page("WIP", [b.frame("Grid", layers)]), b.page("Components", [s.badge, s.tableCell, s.cta, icon])];
  };

  window.FakeFigma.scenarios = scenarios;
})();
