# Use the official Node.js image as the base
FROM node:20

# Create the directory where the app will live inside the container
WORKDIR /usr/src/app

# Copy package files first to take advantage of Docker's layer caching
COPY package*.json ./

# Install all dependencies (including nest-cli for building)
RUN npm install

# Copy the rest of your application source code
COPY . .

# Build the NestJS application (compiles TS to JS in /dist)
RUN npm run build

ENV PORT=3000
EXPOSE 3000

# Start the application using the compiled code
CMD ["node", "dist/main"]