require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Client, GatewayIntentBits, PermissionFlagsBits } = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

// config
const MANAGER_ROLE_ID = process.env.MANAGER_ROLE_ID?.trim() || "";
const MANAGER_ROLE_NAME = process.env.MANAGER_ROLE_NAME?.trim() || "STFRP | Leadership Team";

// persistance
const RESP_FILE = path.join(__dirname, "responses.json");
const ALLOW_FILE = path.join(__dirname, "allowlist.json");

const readJSON = (f, fb) => {
  try { return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : fb; }
  catch { return fb; }
};
const writeJSON = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2), "utf8");

let responses = readJSON(RESP_FILE, {
  redbull: "is Kaps favourite F1 team",
  sftrp: "is the best ERLC server",
});
let allowlist = new Set(readJSON(ALLOW_FILE, []));
const saveResponses = () => writeJSON(RESP_FILE, responses);
const saveAllow = () => writeJSON(ALLOW_FILE, Array.from(allowlist));

// permissions 
const isAdmin = (m) => m?.permissions?.has(PermissionFlagsBits.Administrator);
const hasManagerRole = (m) => {
  if (!m) return false;
  if (MANAGER_ROLE_ID && m.roles.cache.has(MANAGER_ROLE_ID)) return true;
  return m.roles.cache.some(r => r.name.toLowerCase() === MANAGER_ROLE_NAME.toLowerCase());
};
// one role controls everything
const canManage = (m) => !!m && (isAdmin(m) || hasManagerRole(m) || allowlist.has(m.id));

client.once("ready", () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  console.log(`⚙️ Manager role: ${MANAGER_ROLE_ID || MANAGER_ROLE_NAME}`);
});

// qap
function extractFirstArg(text) {
  let s = text.trim();
  if (!s) return { arg: "", rest: "" };
  if (s.startsWith('"')) {
    let i = 1, arg = "", esc = false;
    while (i < s.length) {
      const ch = s[i];
      if (esc) { arg += ch; esc = false; }
      else if (ch === "\\") esc = true;
      else if (ch === '"') return { arg, rest: s.slice(i + 1).trim() };
      else arg += ch;
      i++;
    }
    return { arg: s.slice(1), rest: "" };
  }
  const space = s.indexOf(" ");
  return space === -1 ? { arg: s, rest: "" } : { arg: s.slice(0, space), rest: s.slice(space + 1).trim() };
}

client.on("messageCreate", async (message) => {
  if (!message.guild || message.author.bot) return;

  const raw = message.content.trim();
  const lower = raw.toLowerCase();

  // manage triggers
  if (lower.startsWith("!add ")) {
    if (!canManage(message.member)) return void message.reply("⛔ No permission.");
    const { arg: trigger, rest: response } = extractFirstArg(raw.slice(5));
    if (!trigger || !response) return void message.reply('❌ Usage: `!add "multi word trigger" response`');
    responses[trigger.toLowerCase()] = response; saveResponses();
    return void message.reply(`✅ Added \`${trigger}\` → "${response}"`);
  }

  if (lower.startsWith("!edit ")) {
    if (!canManage(message.member)) return void message.reply("⛔ No permission.");
    const { arg: trigger, rest: newResponse } = extractFirstArg(raw.slice(6));
    const key = trigger?.toLowerCase();
    if (!key || !newResponse || !responses[key]) return void message.reply('❌ Usage: `!edit "existing trigger" new response`');
    responses[key] = newResponse; saveResponses();
    return void message.reply(`✏️ Updated \`${trigger}\` → "${newResponse}"`);
  }

  if (lower.startsWith("!remove ")) {
    if (!canManage(message.member)) return void message.reply("⛔ No permission.");
    const { arg: trigger } = extractFirstArg(raw.slice(8));
    const key = trigger?.toLowerCase();
    if (!key || !responses[key]) return void message.reply('❌ Usage: `!remove "existing trigger"`');
    delete responses[key]; saveResponses();
    return void message.reply(`🗑️ Removed \`${trigger}\``);
  }

  if (lower === "!list") {
    const body = Object.entries(responses).map(([k,v]) => `\`${k}\` → ${v}`).join("\n");
    return void message.reply(body || "⚠️ No triggers yet.");
  }

  // allowlist
  if (lower.startsWith("!allow ")) {
    if (!canManage(message.member)) return void message.reply("⛔ No permission.");
    const user = message.mentions.users.first();
    if (!user) return void message.reply("❌ Usage: `!allow @user`");
    allowlist.add(user.id); saveAllow();
    return void message.reply(`✅ Added ${user} to the allow-list.`);
  }

  if (lower.startsWith("!deny ")) {
    if (!canManage(message.member)) return void message.reply("⛔ No permission.");
    const user = message.mentions.users.first();
    if (!user) return void message.reply("❌ Usage: `!deny @user`");
    allowlist.delete(user.id); saveAllow();
    return void message.reply(`🚫 Removed ${user} from the allow-list.`);
  }

  if (lower === "!allowlist") {
    if (!canManage(message.member)) return void message.reply("⛔ No permission.");
    const ids = Array.from(allowlist);
    return void message.reply(ids.length ? `📝 Allow-list: ${ids.map(id=>`<@${id}>`).join(", ")}` : "ℹ️ Allow-list is empty.");
  }

  // trigger - matching
  const lc = raw.toLowerCase();
  for (const trigger in responses) {
    if (lc.includes(trigger.toLowerCase())) {
      await message.channel.send(responses[trigger]);
      break;
    }
  }
});

// errors
process.on("unhandledRejection", (e) => console.error("🚨 Unhandled Rejection:", e));
process.on("uncaughtException", (e) => console.error("🚨 Uncaught Exception:", e));

client.login(process.env.TOKEN);
