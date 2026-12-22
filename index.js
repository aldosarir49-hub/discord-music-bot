require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');
const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  entersState,
} = require('@discordjs/voice');
const play = require('play-dl');
const ffmpegPath = require('ffmpeg-static');

const PREFIX = 'ش';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

const player = createAudioPlayer();
const queues = new Map();

function attachVoiceDiagnostics(connection, guildId) {
  connection.on('stateChange', (oldState, newState) => {
    console.log(`[VOICE ${guildId}] ${oldState.status} -> ${newState.status}`);
  });

  connection.on('error', (err) => {
    console.error(`[VOICE ERROR ${guildId}]`, err);
  });
}

async function playNext(guildId) {
  const queue = queues.get(guildId);
  if (!queue) return;

  const nextTrack = queue.tracks.shift();
  if (!nextTrack) {
    queue.playing = false;
    return;
  }

  queue.playing = true;

  try {
    const stream = await play.stream(nextTrack.url, {
      discordPlayerCompatibility: true,
    });

    const resource = createAudioResource(stream.stream, {
      inputType: stream.type,
      inlineVolume: true,
    });

    player.play(resource);
    queue.textChannel.send(`جاري التشغيل: **${nextTrack.title}**`).catch(() => {});
  } catch (err) {
    console.error(`[STREAM ERROR ${guildId}]`, err);
    queue.textChannel
      .send('صار خطأ أثناء محاولة التشغيل، تأكدي من صلاحيات البوت أو جربي أغنية ثانية.')
      .catch(() => {});
    playNext(guildId);
  }
}

client.once('ready', () => {
  console.log(`Bot is online as ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;
  if (!message.content.startsWith(PREFIX)) return;

  const query = message.content.slice(PREFIX.length).trim();
  if (!query) return;

  const voiceChannel = message.member?.voice?.channel;
  if (!voiceChannel) {
    return message.reply('ادخلي روم صوتي أولاً ثم أرسلي الأمر.');
  }

  let track = null;
  try {
    if (play.yt_validate(query) === 'video') {
      const info = await play.video_info(query);
      track = { title: info.video_details.title, url: info.video_details.url };
    } else {
      const results = await play.search(query, { limit: 1 });
      if (!results.length) {
        return message.reply('ما لقيت نتيجة مناسبة.');
      }
      track = { title: results[0].title, url: results[0].url };
    }
  } catch (err) {
    console.error('[SEARCH ERROR]', err);
    return message.reply('صار خطأ أثناء البحث عن المقطع.');
  }

  const guildId = message.guild.id;
  let queue = queues.get(guildId);

  if (!queue) {
    const connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: message.guild.id,
      adapterCreator: message.guild.voiceAdapterCreator,
      selfDeaf: true,
    });

    attachVoiceDiagnostics(connection, guildId);

    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 15_000);
    } catch (err) {
      console.error(`[HANDSHAKE TIMEOUT ${guildId}]`, err);
      connection.destroy();
      return message.reply('صار خطأ أثناء محاولة التشغيل، تأكدي من صلاحيات البوت أو جربي أغنية ثانية.');
    }

    connection.subscribe(player);

    queue = {
      connection,
      textChannel: message.channel,
      tracks: [],
      playing: false,
    };
    queues.set(guildId, queue);

    player.on(AudioPlayerStatus.Idle, () => {
      playNext(guildId);
    });

    player.on('error', (err) => {
      console.error(`[PLAYER ERROR ${guildId}]`, err);
      playNext(guildId);
    });
  } else {
    queue.textChannel = message.channel;
  }

  queue.tracks.push(track);

  if (!queue.playing) {
    await playNext(guildId);
  } else {
    message.reply(`تمت إضافة **${track.title}** إلى القائمة.`);
  }
});

client.login(process.env.DISCORD_TOKEN);
