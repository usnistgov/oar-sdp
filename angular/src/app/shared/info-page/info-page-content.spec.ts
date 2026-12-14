import { buildInfoPage } from "./info-page-content";

describe("buildInfoPage", () => {
  const page = buildInfoPage({
    title: "Help",
    intro: ['Intro with a <a href="https://example.org">link</a>.'],
    cards: [
      {
        title: "First card",
        icon: "envelope",
        body: ["Some <b>bold</b> text.", { email: "support@example.org" }],
      },
      {
        title: "Second card",
        body: [{ list: ['See the <a href="/policy">Policy page</a>', 'or <a href="/rmm">the API</a>'] }],
      },
    ],
    closing: ["Thank you,\nThe team"],
  });
  const html = (s: string) => {
    const box = document.createElement("div");
    box.innerHTML = s;
    return box;
  };

  it("keeps the title", () => {
    expect(page.title).toBe("Help");
  });

  it("makes paragraphs, with outside links in a new tab", () => {
    expect(page.intro).toBe('<p>Intro with a <a href="https://example.org" target="_blank" rel="noopener">link</a>.</p>');
  });

  it("makes one card per entry, with a default icon", () => {
    expect(page.cards.map((c) => [c.title, c.icon])).toEqual([
      ["First card", "envelope"],
      ["Second card", "info-circle"],
    ]);
    expect(page.cards[0].html).toContain("<p>Some <b>bold</b> text.</p>");
  });

  it("turns an email block into the email button with a copy button", () => {
    const box = html(page.cards[0].html);
    const link = box.querySelector(".help-email a.info-button");
    expect(link?.getAttribute("href")).toBe("mailto:support@example.org?subject=SDP");
    expect(link?.textContent?.trim()).toBe("support@example.org");
    expect(box.querySelector<HTMLElement>(".help-email .help-copy")?.dataset["copy"]).toBe("support@example.org");
  });

  it("makes bullet lists, keeping links to app pages in the same tab", () => {
    const [policy, api] = Array.from(html(page.cards[1].html).querySelectorAll("ul li a"));
    expect(policy.getAttribute("href")).toBe("#/policy");
    expect(policy.hasAttribute("target")).toBe(false);
    expect(api.getAttribute("href")).toBe("/rmm");
    expect(api.getAttribute("target")).toBe("_blank");
  });

  it("turns new lines into line breaks", () => {
    expect(page.closing).toBe("<p>Thank you,<br>The team</p>");
  });

  it("removes scripts, other tags and event handlers", () => {
    const bad = buildInfoPage({
      cards: [{ title: "Card", body: ['<script>alert(1)</script><img src="x" onerror="alert(1)"><a href="x" onclick="alert(1)">ok</a> <span style="color:red">text</span>'] }],
    });
    expect(bad.cards[0].html).toBe('<p><a href="x" target="_blank" rel="noopener">ok</a> text</p>');
  });

  it("ignores missing or wrongly typed fields instead of failing", () => {
    expect(buildInfoPage({ title: 5 as unknown as string, cards: [{ icon: "Bad Icon!", body: [7 as unknown as string] }] })).toEqual({
      title: "",
      intro: "",
      cards: [{ title: "", icon: "info-circle", html: "" }],
      closing: "",
    });
    expect(buildInfoPage(null as unknown as object)).toEqual({ title: "", intro: "", cards: [], closing: "" });
  });

  it("makes a row of buttons, with an icon on the ones that open a new tab", () => {
    const box = html(
      buildInfoPage({
        intro: [{ buttons: [{ text: "API", link: "/rmm" }, { text: "Help", link: "/help", outline: true }, { text: "Bad", link: "javascript:alert(1)" }] }],
      }).intro,
    );
    const links = Array.from(box.querySelectorAll(".info-buttons a.info-button"));
    expect(links.map((a) => [a.textContent?.trim(), a.getAttribute("href"), a.getAttribute("target")])).toEqual([
      ["API", "/rmm", "_blank"],
      ["Help", "#/help", null],
    ]);
    expect(links[0].querySelector(".pi-external-link")).toBeTruthy();
    expect(links[1].classList).toContain("info-button-outline");
  });

  it("reads the About certification panel and the Policy picture", () => {
    const about = buildInfoPage({
      certification: {
        title: "Certified",
        link: "https://doi.org/x",
        logo: "./assets/images/logo.png",
        text: ["Certified <b>repository</b>."],
        buttons: [{ text: "View", link: "https://doi.org/x" }],
      },
      image: { src: "javascript:alert(1)" },
    });
    expect(about.certification).toEqual(
      expect.objectContaining({ title: "Certified", link: "https://doi.org/x", logo: "./assets/images/logo.png", html: "<p>Certified <b>repository</b>.</p>" }),
    );
    expect(about.certification!.buttons).toContain('class="info-button"');
    expect(about.image).toBeUndefined();
    expect(buildInfoPage({ image: { src: "assets/images/p.png", alt: "Logos" } }).image).toEqual({ src: "assets/images/p.png", alt: "Logos" });
  });
});
