import {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  Collection
} from "discord.js";

import { OWNER_ID, GROQ_API_KEY, DISCORD_TOKEN } from "./config.js";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel]
});

// memory state
const activeChats = new Map(); // channelId -> lastActiveTime
const allowedChannels = new Set(); // channels set by /setchannel

// cooldown (10 min inactivity)
const TIMEOUT = 10 * 60 * 1000;

// AI function
async function askJupy(msg) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${GROQ_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "llama3-70b-8192",
      messages: [
        {
          role: "system",
          content:
            "You are Jupy, a friendly Discord AI. Keep answers short and natural."
        },
        { role: "user", content: msg }
      ]
    })
  });

  const data = await res.json();
  return data.choices[0].message.content;
}

// slash commands handler (simple)
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  // /setchannel
  if (interaction.commandName === "setchannel") {
    if (interaction.user.id !== OWNER_ID) {
      return interaction.reply({
        content: "❌ Nu ai acces la asta.",
        ephemeral: true
      });
    }

    allowedChannels.add(interaction.channel.id);

    return interaction.reply({
      content: "✅ Canal setat pentru Jupy AI!",
      ephemeral: true
    });
  }
});

// message handler
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;

  const channelId = message.channel.id;

  const isAllowed = allowedChannels.has(channelId);
  const isMentioned = message.mentions.has(client.user);

  // RULE 1: only respond if:
  // - mentioned OR channel is allowed
  if (!isMentioned && !isAllowed) return;

  // cooldown logic (auto stop conversation)
  const last = activeChats.get(channelId) || 0;
  const now = Date.now();

  if (now - last > TIMEOUT) {
    // conversation expired
    if (!isMentioned) return; // must re-ping to restart
  }

  activeChats.set(channelId, now);

  const prompt = message.content.replace(/<@!?\\d+>/g, "").trim();

  await message.channel.sendTyping();

  const reply = await askJupy(prompt);

  message.reply(reply);
});

client.once(Events.ClientReady, () => {
  console.log("Jupy is ONLINE 🤖");
});

client.login(DISCORD_TOKEN);
