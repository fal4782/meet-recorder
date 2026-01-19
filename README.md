# Google Meet Recorder Bot

An automated bot that joins Google Meet calls and records them to video files.

## Features

- Joins Google Meet automatically
- Records video and audio
- Saves recording as MP4 file
- Runs in Docker container
- No frontend/backend needed

## Setup

### 1. Project Structure

Create a directory with these files:

```
meet-recorder/
├── Dockerfile
├── docker-compose.yml
├── package.json
├── recorder.js
└── recordings/
```

### 2. Create .env File

Create a `.env` file in the project root:

```env
MEET_LINK=https://meet.google.com/xxx-xxxx-xxx
BOT_NAME=Recorder Bot
```

### 3. Build and Run

**Using Docker Compose (Recommended):**

```bash
# Build the image
docker-compose build

# Run the recorder
docker-compose up
```

**Using Docker directly:**

```bash
# Build
docker build -t meet-recorder .

# Run
docker run -it --rm \
  -e MEET_LINK="https://meet.google.com/xxx-xxxx-xxx" \
  -e BOT_NAME="Recorder Bot" \
  -v $(pwd)/recordings:/recordings \
  --shm-size=2gb \
  meet-recorder
```

## Configuration

### Environment Variables

- `MEET_LINK` (required): Full Google Meet URL
- `BOT_NAME` (optional): Name displayed in the meeting (default: "Recorder Bot")
- `RECORDINGS_DIR` (optional): Directory to save recordings (default: `/recordings`)

## How It Works

1. Bot launches Chrome browser via Puppeteer
2. Navigates to the Google Meet link
3. Disables camera and microphone
4. Joins the meeting
5. Starts screen recording
6. Continues recording until meeting ends or you stop the container
7. Saves recording to `/recordings` directory

## Output

Recordings are saved as:

```
recordings/meet-recording-YYYY-MM-DDTHH-MM-SS-mmmZ.webm
```

## Stopping the Recording

Press `Ctrl+C` or stop the Docker container. The recording will be saved automatically.

```bash
# Stop with Docker Compose
docker-compose down

# Stop Docker container
docker stop <container-id>
```

## Important Notes

### Authentication

- This bot works with **open meetings** (anyone with link can join)
- For meetings requiring authentication, you'll need to modify the script to handle Google login
- Consider Google's Terms of Service when using automation

### Permissions

- Make sure participants are aware they're being recorded
- Check local laws regarding recording consent
- Some organizations block automated browser access

### Resources

- The container needs at least 2GB shared memory (`--shm-size=2gb`)
- Recording quality is set to 1920x1080 at 30fps with VP9 codec
- File sizes vary based on content complexity (typically smaller than MP4)

## Troubleshooting

**Bot can't join meeting:**

- Verify the meeting link is correct and active
- Check if the meeting requires authentication
- Ensure the meeting allows guests to join

**Recording fails:**

- Increase shared memory: `--shm-size=4gb`
- Check disk space in recordings directory
- Review logs: `docker-compose logs -f`

**Video quality issues:**

- Adjust `videoCrf` (lower = better quality, bigger file)
- Modify `videoBitrate` in recorder.js
- Change resolution in viewport settings

## Advanced Usage

### Custom Recording Settings

Edit `recorder.js` to modify:

- Video resolution (change viewport width/height)
- Frame rate (fps setting)
- Video quality (videoCrf: 18-28, lower is better)
- Bitrate (videoBitrate in kbps)

### Run Multiple Recorders

Create separate docker-compose files or run multiple containers with different meeting links:

```bash
docker run -d -e MEET_LINK="https://meet.google.com/aaa-bbbb-ccc" ...
docker run -d -e MEET_LINK="https://meet.google.com/xxx-yyyy-zzz" ...
```

## Legal Disclaimer

Recording meetings may be subject to legal restrictions depending on your jurisdiction and the meeting participants' consent. Always:

- Inform participants that recording is taking place
- Obtain necessary consent before recording
- Comply with Google's Terms of Service
- Follow local privacy and recording laws
