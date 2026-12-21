require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');
const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  entersState
} = require('@discordjs/voice');
const play = require('play-dl');

const PREFIX = 'ش';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates
  ]
});

const player = createAudioPlayer();

client.once('ready', () => {
  console.log(`Bot is online as ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const query = args.join(' ');

  if (!query) {
    return message.reply('اكتبي اسم الأغنية بعد حرف **ش**، مثال: `ش اسم الأغنية`');
  }

  const voiceChannel = message.member?.voice?.channel;
  if (!voiceChannel) {
    return message.reply('ادخلي روم صوتي أولاً عشان أدخل معك!');
  }

  try {
    const connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: message.guild.id,
      adapterCreator: message.guild.voiceAdapterCreator,
      selfDeaf: true
    });

    await entersState(connection, VoiceConnectionStatus.Ready, 15000);

    const searchResults = await play.search(query, { limit: 1 });
    if (!searchResults.length) {
      return message.reply('ما لقيت نتائج لها، جربي اسم ثاني.');
    }

    const song = searchResults[0];
    const stream = await play.stream(song.url);
    const resource = createAudioResource(stream.stream, {
      inputType: stream.type
    });

    player.play(resource);
    connection.subscribe(player);

    message.reply(`جاري التشغيل: **${song.title}**`);
  } catch (err) {
    console.error(err);
    message.reply('صار خطأ أثناء محاولة التشغيل، تأكدي من صلاحيات البوت أو جربي أغنية ثانية.');
  }
});

player.on(AudioPlayerStatus.Idle, () => {
  // البوت يبقى داخل الروم 24 ساعة حتى بعد انتهاء الأغنية
});

player.on('error', (error) => {
  console.error('Audio Player Error:', error);
});

client.login(process.env.DISCORD_TOKEN);
