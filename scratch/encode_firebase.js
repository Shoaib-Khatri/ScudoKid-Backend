const fs = require('fs');
const path = require('path');

const serviceAccount = {
  "type": "service_account",
  "project_id": "scudokid",
  "private_key_id": "b9430c5c07a96694cc631ceb27c92da6ec771d18",
  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDQNpxDSc5n4KWH\ndKMYOIo/CyfkmCb7b/ryyGlV4MeWTg9fnGtpavB11q9ujkBFg+roAQ8ux2UMQo/4\nOkOpJ4AVTaYLcrJXQcX09INtwUjeSVdMHvf0fTUj8hxNlJFvweL5rR9Siu16BqWx\nEvJijVVyKo36iEwYprnMzPxvHWtnu5LaccRaYYM8ODFj2OkY9Q9lkg+LM6Yk3NLy\nmoe1Jh/HROX6gaynXykWWIB/iYnd16VgCyGY3P+26rqco2mqBf6mqdgeKWn0nGyu\nURar3MTDRLB8ifXv611tIP8lRYaNeVgfJJ8tJlWxUYirYAeObT7iW3WWtcTtRqZE\nkWu+tuMZAgMBAAECggEACC9ivIvF5HQtWFeFIypIglVIRTFCCbe2OshsHlHO0XbS\nHeUX8otKAVKQ5PIMpBmdKMUEjsc3OWB907lJTaNdjU4sd94TarYNjSVLlrX2zQjp\nuKFYXVvKtKtg4h/es8ZVy5Dls/39e0LlopdnFeljxtrWEqzm/j/CUBhtgq9lDdfS\nBI+5Zv2fqNvTcQSDxfi17XOwTgOGqu8XRWoHhykETM9EXDDl0fiugZf+rWaQ/OJM\n1AjKAw31YJDDQ6imE1wskv8LnCrtO7amNw8842r5nmHA7RV5NrswSAUhCeiY1D++\nn+5QgVmSzKoKuodc1DXJQI4JavmY+ALJ+mK4/yjxgQKBgQDzKu5oanVu1sYb7soO\nYg/Aer/eyv5Ce0tAGnXgclZUfgx0I0ePt2LKaOzqxvtxNBpz/1RPuE8dZwsCrqAi\n+hULIOd8ByB5/AteXDK67EE1ZhyTlQBml5wwDLVu8aZpTjNAnqTwloYOSSTDQmki\nXwPSFYjBWZ6Avr/ZvtFqztUNkQKBgQDbM3a1ytsn7GcXMfUKOrTT4s9/pNVd/GXM\njxRL/bK7xN/1fQKZdMFVAvUuCvi16ip1NihCE7KSzNzJm64c2nHvVQqa1cOsLD+m\nLlW+WpDkHuqkF2zYwZBtJh4mvMhpC63PMhrhqanWGyYbkeToV1Q2z3or8L49bj6H\nHVAc1mJZCQKBgQDQZr/Sf0LLzogVEm7bKtHDLbBZGfIVOiPA+ayCwpsYaLr1ofLH\nyeyB+rDpecWvPG9bcL1qYVR0p4Y5Mz4NG/WDBx09H8KGqSt5IF1d8/Li9/OPzEh+\npHr4dzvbrIDpiVrFi/FiPC8B+U/nhHgkO/hDSa9dvhfo0RINZMuH1WGk8QKBgAan\nEDJCPtZ+WT6d+Ibf8z7/AjcohIU+tMQ5j28i+vqx5e4oZhzMK1XuKgzErnmu6qz2\nANDIkkHcT9Mak3UyuASAezrpw++ExEXB4D5Pt1gFDDAAuf/2F/EIGCAq2JY/kX3Z\nUnGI2auy1Tw++EiI5fhn4ZhVzSBGKUWmgRju9LspAoGAYm+lXexV049LmLy9k83E\nNcY85qZj41dm+f6xbXwaUWlEPf81QHEDPUkC/qYENvVpIB6JmwO5K5OPeoApaL3D\n64zrRIPpS7qwIUm7JvHTQLo+43gudDPZc1Tyvtc4iVSxpR5C+dm9twzTytrKSIk4\nWPpLdVFEENDTFsuah11pv04=\n-----END PRIVATE KEY-----\n",
  "client_email": "firebase-adminsdk-fbsvc@scudokid.iam.gserviceaccount.com",
  "client_id": "100808102328641367174",
  "auth_uri": "https://accounts.google.com/o/oauth2/auth",
  "token_uri": "https://oauth2.googleapis.com/token",
  "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
  "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-fbsvc%40scudokid.iam.gserviceaccount.com",
  "universe_domain": "googleapis.com"
};

const base64 = Buffer.from(JSON.stringify(serviceAccount)).toString('base64');
console.log('BASE64_LENGTH:', base64.length);
fs.writeFileSync(path.join(__dirname, 'firebase_base64.txt'), base64);
console.log('Wrote to scratch/firebase_base64.txt successfully');
