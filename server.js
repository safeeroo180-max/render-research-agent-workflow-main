
services:
  - type: web
    name: shamtur-ai-server
    runtime: node
    plan: free
    buildCommand: npm install
    startCommand: npm start
    healthCheckPath: /
