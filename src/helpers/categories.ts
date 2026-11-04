export interface IPresetCategory {
  name: string;
  description: string;
  defaultDomains: string[];
}

export const PRESET_CATEGORIES: IPresetCategory[] = [
  {
    name: "Adult & Explicit",
    description: "Pornography, mature content, and sexually explicit websites",
    defaultDomains: [
      "pornhub.com",
      "xvideos.com",
      "xnxx.com",
      "redtube.com",
      "youporn.com",
      "onlyfans.com",
      "chaturbate.com",
      "stripchat.com",
      "cam4.com",
      "livejasmin.com",
    ],
  },
  {
    name: "Gambling & Betting",
    description: "Online casinos, sports betting, and lottery platforms",
    defaultDomains: [
      "bet365.com",
      "pokerstars.com",
      "draftkings.com",
      "fanduel.com",
      "stake.com",
      "1xbet.com",
      "bovada.lv",
      "betway.com",
      "888casino.com",
      "roobet.com",
    ],
  },
  {
    name: "Social Media",
    description: "Social networking, feeds, and messaging platforms",
    defaultDomains: [
      "tiktok.com",
      "instagram.com",
      "facebook.com",
      "snapchat.com",
      "twitter.com",
      "x.com",
      "reddit.com",
      "pinterest.com",
      "tumblr.com",
      "threads.net",
    ],
  },
  {
    name: "Gaming & Streaming",
    description: "Online gaming portals, streaming platforms, and game stores",
    defaultDomains: [
      "roblox.com",
      "steamcommunity.com",
      "steampowered.com",
      "epicgames.com",
      "twitch.tv",
      "discord.com",
      "minecraft.net",
      "riotgames.com",
      "ea.com",
      "battlenet.com",
    ],
  },
  {
    name: "Video & Entertainment",
    description: "Video streaming, entertainment, and movie portals",
    defaultDomains: [
      "youtube.com",
      "netflix.com",
      "disneyplus.com",
      "hulu.com",
      "primevideo.com",
      "vimeo.com",
      "dailymotion.com",
      "crunchyroll.com",
    ],
  },
  {
    name: "Violence & Weapons",
    description: "Firearms, gore, weapons trading, and violent media",
    defaultDomains: [
      "gunbroker.com",
      "guns.com",
      "thebestgore.com",
      "bestgore.fun",
    ],
  },
];

/**
 * Finds the preset category a domain belongs to, if any.
 */
export const detectDomainCategory = (domain: string): string => {
  const clean = domain.toLowerCase();
  for (const cat of PRESET_CATEGORIES) {
    if (cat.defaultDomains.some((d) => clean === d || clean.endsWith(`.${d}`))) {
      return cat.name;
    }
  }
  return "General";
};

