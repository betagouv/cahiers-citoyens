web: npm start
worker: node dist/jobs/tchap-bot.mjs
postdeploy: npm run db:migrate && npm run db:seed -- --if-empty
