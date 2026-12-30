import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

const helpSections: Array<{ title: string; body: string; extraParagraphs?: string[] }> = [
  {
    title: "What this app is for",
    body: "Bonsai Journal helps you keep track of your bonsai and pre-bonsai collection, what each tree is, how it's doing, when you last watered or fed it, and what it looked like over time. Most of us don't reliably remember what we did to get a good result, or why something didn't work out. Keeping a record of what you did and when means you can look back later and actually understand what worked, what didn't, or how you got a particular result. It's also a place to plan ahead, both the near term care and the longer term development of each tree, so nothing slips through the cracks.",
  },
  {
    title: "Your Collection page",
    body: "This is your home base, a grid of all your trees. Each card shows a cover photo and the tree's basic info. Tap a card to open that tree's page. Use the search box to find a tree by name, species, or tag. If you have tasks coming up, the Upcoming Care box appears at the top. To come back to this Help page, tap the question mark near the top of the Collection page.",
  },
  {
    title: "Filtering your collection",
    body: "Use the filter options above the grid to narrow things down by climate, foliage type, growth stage, health status, dormancy, or your own tags. Tap a filter to open its list of options, and choose whether you want to include only trees that match, or exclude trees that match, so you can show only trees in the Trunk Development stage, or hide everything tagged sold. You can combine filters, and they'll narrow the list together. Your filters stay active as you move between trees and when you come back to the Collection page. The Dormancy filter works a little differently, just choose Dormant, Active, or All.",
  },
  {
    title: "Selecting multiple trees at once",
    body: "You can select more than one tree on the Collection page and apply care or a plan to all of them together, handy when a group of trees got the same treatment, like a round of feeding or moving a batch indoors for winter. Switch into selection mode, tap each tree you want to include, then choose Log Care or Schedule Care from the selection toolbar. Fill it in once, and it applies to every tree you selected. You can also begin or end dormancy for all the selected trees at once, as described in Dormancy. Plans made this way are one time tasks. When they come due, you can finish many of them together from the Upcoming Care box, as described in Completing many scheduled tasks at once. To look through just the trees you picked, tap View, then use Previous and Next to move between them.",
  },
  {
    title: "Adding a tree",
    body: "Tap Add Tree and fill in what you know: name, species, style, stage, status, when you acquired it, and any notes. You don't need every field filled in to save it.",
  },
  {
    title: "The Species field",
    body: "As you type in the Species field, the app suggests matches so you don't have to remember exact names or spellings. Suggestions come from a built-in list of common bonsai species, plus any species you've already used elsewhere in your own collection. Pick one and it fills in Species for you, and if Name is still blank, it fills that in too using the common name. You can also just type a species name straight into the Name field, when you tap away, the app checks whether it matches a known species and offers to fill in Species for you. If Species already has something in it, changing Name won't overwrite it, that's on purpose, so the app never quietly changes something you've already set.",
  },
  {
    title: "A tree's detail page",
    body: "This is where you manage one tree. You can edit its info, add photos, log care, set reminders, and see its full history. Previous and Next at the top move you to the next tree in your collection, and they follow any filters you have on.",
  },
  {
    title: "Notes on a tree",
    body: "Use the Notes field for anything worth remembering, such as where a tree came from or your plans for it. To add notes for the first time, tap Edit on the tree's page. After that, tap the expand icon on the Notes panel to read them full screen, and tap the pencil there to edit them.",
  },
  {
    title: "The Care Journal",
    body: "The Care Journal on each tree's page keeps everything you've done and planned. Use All, Completed, and Planned to choose what you see, or tap the expand icon to open it full screen. Tap the pencil on an entry to fix it, or the bin to delete it. If you logged something by mistake that still needs doing, tap its pencil and choose Return to planned. When you change a tree's health status, the journal records it for you. If the change happened earlier, tap the date on that entry to correct it.",
  },
  {
    title: "Adding a photo",
    body: "On a tree's page, go to Progression and tap Add Photo. Each new photo automatically becomes the tree's cover, so if you're adding older photos, tap the star on the one you want as the cover when you're done. Photos are arranged by the date taken, oldest first. A new photo gets today's date, but you can change it: tap the date under the photo, pick the right day, and save, and the photo moves to its proper place.",
  },
  {
    title: "Viewing your progress photos",
    body: "Tap any photo to open it full screen. On a phone, swipe left or right to move between photos. On a computer, use the arrows on the screen or the left and right arrow keys. To look closer, pinch, double tap, or use the plus and minus buttons, then drag to move around the photo. Swiping only changes photos at normal size, so zoom back out first. Tap Add a note to record what was going on, like a repotting or a round of pruning. Photos with a note show a small note icon.",
  },
  {
    title: "Choosing and framing a cover photo",
    body: "The cover is the main picture on a tree's page and on its card on the Collection page. To choose it, tap the star on any progress photo. The app picks a tall or wide frame to suit the photo. To change it, tap Reposition on the cover. Portrait gives a tall frame, good for upright trees and cascades. Landscape gives a wide frame, good for forests and wide trees. Fit whole photo shows the entire picture, with soft blurred edges filling any space left over.",
    extraParagraphs: [
      "With Portrait or Landscape, you can also drag the photo, use the zoom slider, or tap Nebari or Apex to focus on the base or the top of the tree. Tap Save Position to keep your changes. On the Collection page, Portrait and Landscape covers fill the card, so the edges may be cropped. To see the whole tree there, choose Fit whole photo.",
    ],
  },
  {
    title: "Logging care",
    body: "Tap Log Care, pick what you did such as watering, fertilizing, or pruning, add a date and any notes, and save. It shows up in that tree's journal. If the same care was done to several trees, you don't have to log it one at a time. Select them on the Collection page and log it once for all of them, as described in Selecting multiple trees at once.",
  },
  {
    title: "Setting reminders",
    body: "Reminders let you flag something to do in the future, like checking for pests in two weeks. To set one, open the tree and tap Plan in the Care Journal. Set a one-time reminder for something that only needs doing once, or make it recurring, such as watering every day or fertilizing every two weeks, and choose months to skip when the tree goes dormant for part of the year. They'll show up in the journal so you don't forget. You can also plan a one time task for several trees at once by selecting them on the Collection page. Recurring plans are set up one tree at a time, so open the tree and set it there.",
  },
  {
    title: "Notifications",
    body: "Bonsai Journal can send you one notification each morning, around 8am Eastern time, telling you how many care tasks are due today and how many are overdue. If nothing is due, nothing is sent. An overdue task keeps being counted every day until you complete it or skip it, so the way to clear it is to deal with it. To turn notifications on, tap Notifications at the top of the screen, switch on Daily care notification on this device, and choose Allow when your browser asks. The setting is per device, so turn it on for each phone or computer where you want them, and turn it off the same way. Once it's on, tap Send test notification to check it's working, the test goes to every device you've turned on. On an iPhone or iPad, notifications only work from the installed app, so add Bonsai Journal to your Home Screen from Safari first, as described in Installing the app on your phone or computer, then open it from there and turn notifications on. On a Mac, if the test doesn't appear, open System Settings, go to Notifications, make sure every Google Chrome entry in the list is allowed, then quit Chrome completely and reopen it. Also check that Do Not Disturb or a Focus mode isn't on. If you chose Block by mistake, allow notifications for Bonsai Journal in your browser or device settings, then come back and switch it on.",
    extraParagraphs: [
      "Clearing your browsing data or reinstalling the app turns notifications off on that device, so switch them back on afterwards.",
    ],
  },
  {
    title: "Completing a scheduled task",
    body: "There are two ways to mark a planned task done. Tap the circle icon next to it in the journal for a one-tap shortcut, it logs the care and, if it's a recurring task, moves it forward to its next due date automatically. Or open the task by tapping its pencil icon, check Task completed, confirm the date it was actually done, and save. That same dialog also lets you Skip a recurring task instead, moving it to its next occurrence without logging any care.",
  },
  {
    title: "Completing many scheduled tasks at once",
    extraParagraphs: [
      "In Select mode, Reschedule moves all ticked tasks to one new date, today or later. They stop showing as overdue and will come due on the new date.",
      "Repeating tasks: their future dates count from the new date. Often this changes nothing, for example, a weekly task moved by one week stays on the same day of the week. If it does throw off the rhythm, fix it after you do the task: open the tree page, choose Edit on the task, and change its next due date back to its usual day. For example, if you fertilize on the 15th of each month and move November's to the 22nd, the next one will be set for December 22. Change it to December 15 and it is back on schedule.",
    ],
    body: "When several trees have the same task due, you don't have to visit each one. On the Collection page, open the Upcoming Care box at the top and tap View all to see every overdue and upcoming task, then tap Select and tick the tasks you want to finish. To save time, tap a task type such as Fertilizing to tick every task of that type, or use the search box to narrow the list by tree name, task type, or notes, then tap Select all shown. At the bottom, choose which date to record. Done on lets you pick the day you actually did the work, today or any earlier day, and it applies to every task you ticked. On each task's scheduled date records each task on its own planned date instead, which is handy when you did everything on schedule but never marked it. Tasks that aren't due yet can't be recorded on their scheduled date, so the app unticks them and lets you know, and choosing Done on again brings them back. Tap Mark done, and if you picked more than one task you'll see a short summary to confirm first. Each task is handled the same way as the circle icon: the care is logged with its notes, a one time task is removed from your list, and a recurring task moves forward to its next due date. This only completes tasks exactly as planned. For care you didn't plan, go to the Collection page, select the trees, and choose Log Care.",
  },
  {
    title: "The Care Calendar",
    body: "Open Care Calendar from the menu. It has three tabs: Calendar, Monthly Guide, and Roadmap. On the Calendar tab, choose your climate zone and the kinds of trees you grow, and you'll see the typical care for each month, such as watering, fertilizing, pruning, repotting, and wiring. Turn on Show advanced tasks to add techniques for experienced growers and strong, healthy trees. The timing is approximate, so always go by what your tree is actually doing. The calendar doesn't create reminders for you. To be reminded about something, plan it on the tree's page.",
  },
  {
    title: "The Monthly Guide",
    body: "The Monthly Guide is a checklist for each month of the year, covering things like watering, fertilizing, pruning, pests, and winter protection, with one main focus for the month. It opens on the current month, and you can tap any other month to look back or plan ahead. It's written for cold-winter climates, so the timing may be different where you live.",
  },
  {
    title: "The Roadmap",
    body: "The Roadmap shows the long view of growing a bonsai in four stages: Establishment, Trunk Development, Primary Branch Development, and Ramification & Refinement. Tap a stage to see what to aim for, how long it usually takes, common mistakes, and how to tell when your tree is ready to move on. Tap the picture to see the whole roadmap full screen.",
    extraParagraphs: [
      "The stages match the Development Stage field on each tree, and the Roadmap shows how many of your trees are at each one. Tap View my trees in this stage to see them on the Collection page. If a tree isn't being counted, edit it and set its Development Stage.",
    ],
  },
  {
    title: "Plant Another Tree and Add Duplicate Tree",
    body: "From a tree's detail page, these buttons let you start a new tree entry pre-filled with that tree's info, handy for trees from the same batch or with similar care needs.",
  },
  {
    title: "Dormancy",
    body: "Many trees rest for part of the year. Dormancy lets you mark that without changing a tree's health status, because a tree can be dormant and healthy at the same time. Open a tree and tap Begin dormancy. The tree gets a small Dormant badge with a snowflake on its card and next to its name, its details show Dormant since and the date, and the journal gets a Began dormancy entry dated today. When it wakes up in spring, tap End dormancy, and the journal gets an Ended dormancy entry.",
    extraParagraphs: [
      "To do a group at once, such as the day your trees go into winter storage, select them on the Collection page and tap Begin dormancy or End dormancy in the selection toolbar. Trees already in that state are left as they are. Right after either button, a message appears for a few seconds with an Undo button, in case you tapped it by mistake. To see only resting trees, or only trees that are awake, use the Dormancy filter on the Collection page.",
      "Dormancy doesn't pause reminders. For tasks you don't want during the dormant months, choose months to skip when you set up the reminder. Dormant used to be one of the health status choices. Trees that had it were switched over automatically: they're now marked dormant, and their health status went back to what it was before, or to Healthy if the app couldn't tell.",
    ],
  },
  {
    title: "Archiving a tree",
    body: "Not every tree makes it, and some move on to a new home. Archiving lets you keep the full record of a tree while moving it out of your everyday collection. Open the tree, tap Archive, set the date, and if you like, pick a reason, such as Died, Failed seedling, Failed cutting, Failed layer, Failed graft, Gave away or sold, or Other, and add a note about what happened. Before you confirm, the app tells you how many planned reminders the tree has, because archiving removes them. Everything else stays: care history, photos, and notes, and the journal gets an Archived entry listing the plans that were removed. An archived tree no longer appears on the Collection page, in Upcoming Care, in your daily notification, or in your collection stats. To see archived trees, open Archive from the menu, and tap Open on any tree to view its full record. The Stats page also shows an Archive summary by year and by reason. If a tree comes back to life, or a sale falls through, open it and tap Restore. It returns to your collection with all its history, but its old reminders do not come back, so set new ones if you need them.",
  },
  {
    title: "Deleting a tree",
    body: "Deleting a tree permanently removes it along with its care history, reminders, and photos, and it can't be undone. If a tree has died or moved on, archive it instead, so you keep its record.",
  },
  {
    title: "Tags",
    body: "Tags are yours to define, there's no fixed list. Assign any label that makes sense to you, like yamadori, workshop 2026, or sold, so you can quickly find or group trees later using words that actually mean something to you, not just the built-in fields like stage or status. To add a tag, open a tree's info when adding or editing it and type the tag into the tags field, you can add as many as you like to a single tree. To filter by tag, use the tag filter on the Collection page the same way you'd filter by climate or stage: pick one or more tags, and choose whether to show only trees with those tags or hide them.",
  },
  {
    title: "Your stats",
    body: "Open Stats from the menu for an overview of your collection: how many trees you have, their climates and foliage types, their health, and the trees you added most recently. Archived trees are summarized separately.",
  },
  {
    title: "Installing the app on your phone or computer",
    body: "Bonsai Journal can be installed like an app right from your web browser, no app store needed. On an iPhone or iPad, open the app in Safari, it has to be Safari and not Chrome, then tap the Share button, scroll down and tap Add to Home Screen, then tap Add. It'll show up on your home screen and open full screen like a regular app. On an Android phone, open the app in Chrome, tap the three dot menu, tap Install app or Add to Home screen, and confirm. On a computer using Chrome or Edge, look for an install icon in the address bar, a small monitor with a downward arrow or a plus sign, click it, then click Install, and it'll open in its own window that you can pin to your taskbar or dock. Once installed this way, it works the same as visiting it in the browser, same data, same login, just quicker to get to.",
  },
  {
    title: "Updates and closing the app",
    body: "When a new version of Bonsai Journal is ready, you'll see a message saying a new version is available. Save anything you're working on, then tap Reload.",
    extraParagraphs: [
      "On a computer, if you close the installed app's window while a photo or another full-screen view is open, you'll be asked to confirm first. The message may mention unsaved changes, even if there aren't any. To go back to the app, choose Cancel, then use the Close or X button inside the app to close just that view.",
    ],
  },
  {
    title: "If something looks off",
    body: "If a photo or field looks wrong or missing, try refreshing the page first. If it's still off, or you have an idea to make the app better, tap the green message button in the bottom corner, choose Bug, Idea, or Other, and tell us what you saw. Every message helps.",
  },
];

const helpGroupOrder = [
  {
    title: "Getting started",
    sectionTitles: [
      "What this app is for",
      "Adding a tree",
      "The Species field",
      "Plant Another Tree and Add Duplicate Tree",
      "Installing the app on your phone or computer",
    ],
  },
  {
    title: "Your collection",
    sectionTitles: [
      "Your Collection page",
      "Filtering your collection",
      "Selecting multiple trees at once",
      "Tags",
      "Your stats",
    ],
  },
  {
    title: "Each tree",
    sectionTitles: [
      "A tree's detail page",
      "Notes on a tree",
      "The Care Journal",
      "Dormancy",
      "Archiving a tree",
      "Deleting a tree",
    ],
  },
  {
    title: "Photos",
    sectionTitles: [
      "Adding a photo",
      "Viewing your progress photos",
      "Choosing and framing a cover photo",
    ],
  },
  {
    title: "Care and reminders",
    sectionTitles: [
      "Logging care",
      "Setting reminders",
      "Completing a scheduled task",
      "Completing many scheduled tasks at once",
      "Notifications",
    ],
  },
  {
    title: "Care guides",
    sectionTitles: ["The Care Calendar", "The Monthly Guide", "The Roadmap"],
  },
  {
    title: "Updates and feedback",
    sectionTitles: ["Updates and closing the app", "If something looks off"],
  },
];

const sectionsByTitle = new Map(helpSections.map((section) => [section.title, section]));
const helpGroups = helpGroupOrder.map((group) => ({
  ...group,
  sections: group.sectionTitles.map((title) => sectionsByTitle.get(title)!),
}));

function getSectionId(title: string) {
  return title.toLowerCase().replaceAll("'", "").replaceAll(" ", "-");
}

export default function HelpPage() {
  const contentsRef = useRef<HTMLDivElement>(null);
  const [isWideScreen, setIsWideScreen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 640,
  );
  const [showContentsButton, setShowContentsButton] = useState(false);

  useEffect(() => {
    const updateViewport = () => setIsWideScreen(window.innerWidth >= 640);
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;

    let targetId = hash;
    try {
      targetId = decodeURIComponent(hash);
    } catch {
      // Use the raw fragment if it is not valid URI encoding.
    }
    const target = document.getElementById(targetId);
    if (!target) return;

    const frame = window.requestAnimationFrame(() => {
      target.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const contents = contentsRef.current;
    if (!contents) return;

    const updateButtonVisibility = () => {
      setShowContentsButton(contents.getBoundingClientRect().bottom <= 0);
    };

    if (typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(([entry]) => {
        setShowContentsButton(
          !entry.isIntersecting && entry.boundingClientRect.bottom <= 0,
        );
      });
      observer.observe(contents);
      return () => observer.disconnect();
    }

    window.addEventListener("scroll", updateButtonVisibility, { passive: true });
    window.addEventListener("resize", updateButtonVisibility);
    updateButtonVisibility();
    return () => {
      window.removeEventListener("scroll", updateButtonVisibility);
      window.removeEventListener("resize", updateButtonVisibility);
    };
  }, []);

  return (
    <div className="space-y-8 pb-12 animate-in fade-in duration-500">
      <Link href="/">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-4 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Collection
        </Button>
      </Link>

      <div className="max-w-3xl">
        <h1 className="text-3xl font-serif text-foreground">Help</h1>

        <div
          ref={contentsRef}
          id="help-contents"
          style={{ scrollMarginTop: "calc(env(safe-area-inset-top) + 6rem)" }}
          className="mt-8 mb-10 rounded-xl border border-border/60 bg-card p-4 text-foreground shadow-sm sm:p-5"
        >
          <h2 className="mb-4 text-xl font-serif text-foreground">Contents</h2>
          <nav aria-label="Help contents">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              {helpGroups.map((group) => (
                <details
                  key={group.title}
                  open={isWideScreen}
                  className="min-w-0 rounded-lg border border-border/60 bg-background/50 px-3"
                >
                  <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {group.title}
                  </summary>
                  <ul className="pb-2">
                    {group.sections.map((section) => {
                      const id = getSectionId(section.title);
                      return (
                        <li key={section.title}>
                          <a
                            href={`#${id}`}
                            className="flex min-h-11 items-center rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7"
                          >
                            {section.title}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              ))}
            </div>
          </nav>
        </div>

        <div className="space-y-8">
          {helpGroups.map((group) => (
            <div key={group.title} className="space-y-3">
              <h2
                data-testid="help-page-group-title"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                {group.title}
              </h2>
              <div className="divide-y divide-border">
                {group.sections.map((section) => {
                  const id = getSectionId(section.title);
                  return (
                    <section
                      key={section.title}
                      id={id}
                      style={{ scrollMarginTop: "calc(env(safe-area-inset-top) + 6rem)" }}
                      className="space-y-3 py-6 first:pt-0 last:pb-0"
                    >
                      <h3 className="text-xl font-serif text-foreground">
                        {section.title}
                      </h3>
                      <p className="text-muted-foreground leading-7">
                        {section.body}
                      </p>
                      {section.extraParagraphs?.map((paragraph) => (
                        <p key={paragraph} className="text-muted-foreground leading-7">
                          {paragraph}
                        </p>
                      ))}
                    </section>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {showContentsButton && (
        <a
          href="#help-contents"
          className="fixed bottom-4 left-4 z-40 inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground shadow-lg transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Contents
        </a>
      )}
    </div>
  );
}