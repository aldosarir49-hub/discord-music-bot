require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');
const { Shoukaku, Connectors } = require('shoukaku');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const lavalinkHost = (process.env.LAVALINK_HOST || '')
  .replace(/\s+/g, '')
  .replace(/^(wss?:\/\/|https?:\/\/)/i, '')
  .replace(/\/+$/, '');
const lavalinkPort = (process.env.LAVALINK_PORT || '443').replace(/\s+/g, '');
const lavalinkPassword = (process.env.LAVALINK_PASSWORD || '').trim();
const lavalinkSecure =
  (process.env.LAVALINK_SECURE || 'true').trim().toLowerCase() === 'true';

const cleanPort =
  lavalinkSecure && lavalinkPort === '443' ? '' : `:${lavalinkPort}`;

const nodes = [
  {
    name: 'railway-lavalink',
    url: `${lavalinkHost}${cleanPort}`,
    auth: lavalinkPassword,
    secure: lavalinkSecure,
  },
];

console.log('Lavalink nodes:', JSON.stringify(nodes));

const shoukaku = new Shoukaku(new Connectors.DiscordJS(client), nodes);
const queues = new Map();

shoukaku.on('error', (name, error) => {
  console.error(`[Lavalink ${name}] Error:`, error);
});

shoukaku.on('ready', (name) => {
  console.log(`[Lavalink ${name}] Ready and connected!`);
});

shoukaku.on('close', (name, code, reason) => {
  console.log(`[Lavalink ${name}] Closed (${code}): ${reason || ''}`);
});

client.once('clientReady', () => {
  console.log(`Logged in as ${client.user.tag}!`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  const content = message.content.trim();

  // أمر التشغيل: ش <اسم الأغنية أو الرابط>
  if (content.startsWith('ش ')) {
    const query = content.slice(2).trim();
    if (!query) {
      return message.reply('اكتب اسم الأغنية أو الرابط بعد `ش`.');
    }

    const voiceChannel = message.member?.voice?.channel;
    if (!voiceChannel) {
      return message.reply('ادخل روم صوتي أولاً!');
    }

    const node = shoukaku.options.nodeResolver(shoukaku.nodes);
    if (!node) {
      return message.reply('خادم الصوت (Lavalink) غير متصل حالياً، جرب بعد شوي.');
    }

    try {
      const search = query.startsWith('http') ? query : `ytsearch:${query}`;
      const result = await node.rest.resolve(search);

      if (!result || result.loadType === 'empty' || result.loadType === 'error') {
        return message.reply('ما لقيت نتائج للبحث.');
      }

      const track =
        result.loadType === 'playlist'
          ? result.data.tracks[0]
          : Array.isArray(result.data)
            ? result.data[0]
            : result.data;

      if (!track) {
        return message.reply('تعذر تحميل المقطع.');
      }

      let player = shoukaku.players.get(message.guild.id);
      if (!player) {
        player = await shoukaku.joinVoiceChannel({
          guildId: message.guild.id,
          channelId: voiceChannel.id,
          shardId: message.guild.shardId || 0,
          deaf: true,
        });

        player.on('end', () => {
          const queue = queues.get(message.guild.id);
          if (queue && queue.length > 0) {
            const next = queue.shift();
            player.playTrack({ track: { encoded: next.encoded } });
            message.channel.send(`جاري تشغيل: **${next.info.title}**`);
          }
        });
      }

      let queue = queues.get(message.guild.id);
      if (!queue) {
        queue = [];
        queues.set(message.guild.id, queue);
      }

      if (player.track) {
        queue.push(track);
        return message.reply(`تمت الإضافة لقائمة الانتظار: **${track.info.title}**`);
      } else {
        await player.playTrack({ track: { encoded: track.encoded } });
        return message.reply(`جاري تشغيل: **${track.info.title}**`);
      }
    } catch (err) {
      console.error('Play error:', err);
      return message.reply('صار خطأ أثناء التشغيل، تأكدي من صلاحيات البوت أو جربي أغنية ثانية.');
    }
  }

  // أمر الإيقاف والخروج
  if (content === 'وقف' || content === 'اطلع') {
    const player = shoukaku.players.get(message.guild.id);
    if (!player) {
      return message.reply('البوت مو داخل روم صوتي.');
    }
    queues.delete(message.guild.id);
    await shoukaku.leaveVoiceChannel(message.guild.id);
    return message.reply('تم الإيقاف والخروج.');
  }

  // أمر التخطي
  if (content === 'تخطي' || content === 'س') {
    const player = shoukaku.players.get(message.guild.id);
    if (!player) {
      return message.reply('ما فيه شيء شغال حالياً.');
    }
    await player.stopTrack();
    return message.reply('تم التخطي.');
  }
});

client.login(process.env.DISCORD_TOKEN);
