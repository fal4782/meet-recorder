FROM node:18-bullseye

# Install dependencies for Chromium and FFmpeg
RUN apt-get update && apt-get install -y \
    chromium \
    ffmpeg \
    xvfb \
    pulseaudio \
    dbus-x11 \
    && rm -rf /var/lib/apt/lists/*

# Set up working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install Node dependencies
RUN npm install

# Copy application files
COPY . .

# Create recordings directory
RUN mkdir -p /recordings

# Set environment variables
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    DISPLAY=:99

# Run the bot
CMD ["xvfb-run", "-a", "node", "recorder.js"]