const https = require('https');
const http = require('http');
const fs = require('fs');
const querystring = require('querystring');

const twitch_client_id = '9brvva940h2e8od6d48z9tigufssgk';
const twitch_client_secret = 'tdjv0n1ga6rmsslidmegpvl1y4kbc6';
const spreadsheet_id = '1MwMQ-ZuNaQMx4eD0qTBj2sXsbtYBeCTIjesfoqdP7v0';
const credentials = JSON.parse(fs.readFileSync('credentials.json'));

let tokenCache = null;  // Stores my twitch access token so I don't have to request a new one every time
let tokenExpiry = null; // Stores the expiry time of the current token so I know when to get a new one 
let googleTokenCache = null; // Stores my Google access token so I don't have to request a new one every time
let googleTokenExpiry = null; // Stores the expiry time of the current Google token so I know when to get a new one

// Authenticates with Google using our service account credentials
// Creates a signed JWT token and exchanges it for a Google OAuth2 access token
// This token is then used to authorize write requests to Google Sheets
function getGoogleToken(callback) {    

    if (googleTokenCache && googleTokenExpiry && Date.now() < googleTokenExpiry) {
        console.log('Using cached Google token');
        callback(googleTokenCache);
        return;
    }

    console.log('Getting new Google token');
    const now = Math.floor(Date.now() / 1000);
    
    const header = Buffer.from(JSON.stringify({
        alg: 'RS256',
        typ: 'JWT'
    })).toString('base64url');

    const claim = Buffer.from(JSON.stringify({
        iss: credentials.client_email,
        scope: 'https://www.googleapis.com/auth/spreadsheets',
        aud: 'https://oauth2.googleapis.com/token',
        exp: now + 3600,
        iat: now
    })).toString('base64url');

    const crypto = require('crypto');
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(header + '.' + claim);
    const signature = sign.sign(credentials.private_key, 'base64url');

    const jwt = header + '.' + claim + '.' + signature;

    const postData = querystring.stringify({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt
    });

    const options = {
        hostname: 'oauth2.googleapis.com',
        path: '/token',
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Content-Length': postData.length
        }
    };

    const request = https.request(options, function(response) {
        let data = '';
        response.on('data', function(chunk) {
            data += chunk.toString();
        });
        response.on('end', function() {
             const parsed = JSON.parse(data);
            googleTokenCache = parsed.access_token;
            googleTokenExpiry = Date.now() + (3600 * 1000);
            callback(parsed.access_token);
        });
    });

    request.write(postData);
    request.end();
}

// creating our server and defining how it should respond to different requests
const server = http.createServer(function(req, res) {
    
    if (req.method === 'GET' && req.url === '/') {
        fs.readFile('form.html', function(err, data) {
            if (err) {
                res.writeHead(404);
                res.end('Page not found');
                return;
            }
            res.writeHead(200, {'Content-Type': 'text/html'});
            res.end(data);
        });

    } else if (req.method === 'POST' && req.url === '/search') {
        let body = '';
        req.on('data', function(chunk) {
            body += chunk.toString();
        });
        req.on('end', function() {
            const parsed = querystring.parse(body);
            const gameName = parsed.game_name;
            handleSearch(gameName, res);
        });

    } else {
        res.writeHead(404);
        res.end('Page not found');
    }
});

server.listen(3000, function() {
    console.log('Server running at http://localhost:3000');
});

//Now I need to get my twitch access token 
//First checks if we already have a token that isn't expired, if we don't we ask Twitch for a new one
function getTwitchAccessToken(callback) {
    if (tokenCache && tokenExpiry && Date.now() < tokenExpiry) {  // If we have a cached token and it's not expired, use it
        console.log('Using cached token');
        callback(tokenCache);
        return;
    }

    console.log('Getting new Twitch token'); //if expired or no token, get a new one

    const postData = querystring.stringify({
        client_id: twitch_client_id,
        client_secret: twitch_client_secret,
        grant_type: 'client_credentials'
    });

    const options = {
        hostname: 'id.twitch.tv',
        path: '/oauth2/token',
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Content-Length': postData.length
        }
    };

    const request = https.request(options, function(response) {
        let data = '';
        response.on('data', function(chunk) {
            data += chunk.toString();
        });
        response.on('end', function() {
            const parsed = JSON.parse(data);
            tokenCache = parsed.access_token;
            tokenExpiry = Date.now() + (parsed.expires_in * 1000);
            callback(tokenCache);
        });
    });

    request.write(postData);
    request.end();
}

//Getting the Twitch game ID based on the game name the user entered in the form
//Needed because Twitch's API uses game IDs for searching streams, not game names, so I have to convert the name to an ID first before I can search for streams of that game
function getTwitchGameId(gameName, token, callback) {
    console.log('Getting Twitch game ID for:', gameName);
    const options = {
        hostname: 'api.twitch.tv',
        path: `/helix/games?name=${encodeURIComponent(gameName)}`,
        method: 'GET',
        headers: {
            'Client-Id': twitch_client_id,
            'Authorization': `Bearer ${token}`
        }
    };

    const request = https.request(options, function(response) {
        let data = '';
        response.on('data', function(chunk) {
            data += chunk.toString();
        });
        response.on('end', function() {
            if (response.statusCode === 401) {
                console.log('Token expired, clearing cache');
                tokenCache = null;
                tokenExpiry = null;
                callback(null);
                return;
            }
            const parsed = JSON.parse(data);
            if (!parsed.data || parsed.data.length == 0) {
                callback(null);
                return;
            }
            const gameId = parsed.data[0].id;
            console.log('Found Twitch game ID:', gameId);
            callback(gameId);
        });
    });

    request.end();
}

//Searches Twitch for live streams of the specified game ID and returns the results to the user
function searchTwitchStreams(gameId, token, callback) {
    console.log('Searching Twitch streams for game ID:', gameId);
    const options = {
        hostname: 'api.twitch.tv',
        path: '/helix/streams?game_id=' + gameId + '&first=10', // Get the top 10 streams for this game
        method: 'GET',
        headers: {
            'Client-Id': twitch_client_id,
            'Authorization': `Bearer ${token}`
        }
    };

    const request = https.request(options, function(response) {
        let data = '';
        response.on('data', function(chunk) {
            data += chunk.toString();
        });
        response.on('end', function() {
            if (response.statusCode === 401) {
                console.log('Token expired, clearing cache');
                tokenCache = null;
                tokenExpiry = null;
                callback(null);
                return;
            }
            const parsed = JSON.parse(data);
            if (!parsed.data || parsed.data.length === 0) {  // if no streams found
                callback(null);
                return;
            }
            console.log('Found ' + parsed.data.length + ' streams');
            callback(parsed.data);
        });
    });

    request.end();
}

//Finally,  now we are ready to save our stream data to Google Sheets

function saveToSheets(gameName, streams, callback){
    console.log('Saving to Google Sheets');

    getGoogleToken(function(googleToken) {
        const headers = [['Game', 'Streamer', 'Title', 'Viewers', 'Searched At(TimeStamp)']];
        const rows = streams.map(function(stream) {
            return [
                gameName,
                stream.user_name,
                stream.title,
                stream.viewer_count,
                new Date().toLocaleString()
            ];
        });
        const values = headers.concat(rows);

        const postData = JSON.stringify({
            values: values
        });

        const options = {
            hostname: 'sheets.googleapis.com',
            path: '/v4/spreadsheets/' + spreadsheet_id + '/values/Sheet1!A1:E1:append?valueInputOption=RAW',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData),
                'Authorization': 'Bearer ' + googleToken
            }
        };

        const request = https.request(options, function(response) {
            let data = '';
            response.on('data', function(chunk) {
                data += chunk.toString();
            });
            response.on('end', function() {
                console.log('Saved to Google Sheets');
                callback();
            });
        });

        request.write(postData);
        request.end();
    });
}

//Orchestrator of our program's flow
// Handles processing of Search request -->getting Twitch access token --> Retrieving game ID --> Stream Search --> Saving to Sheets --> Returning results to user
function handleSearch(gameName, res) {
    getTwitchAccessToken(function(token) {
        if (!token) {
            res.writeHead(500);
            res.end('Error getting Twitch access token');
            return;
        }
        getTwitchGameId(gameName, token, function(gameId) {
            if (!gameId) {
                res.writeHead(404);
                res.end('Game not found');
                return;
            }
            searchTwitchStreams(gameId, token, function(streams) {
                if (!streams) {
                    res.writeHead(404);
                    res.end('Streams not found');
                    return;
                }
                saveToSheets(gameName, streams, function(sheetsResponse) {
                    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
                    
                    let html = '<h1>Live Streams for ' + gameName + '</h1>';
                    html += '<table border="1">';
                    html += '<tr><th>Streamer</th><th>Viewers</th><th>Title</th></tr>';
                    
                    streams.forEach(function(stream) {
                        html += '<tr>';
                        html += '<td>' + stream.user_name + '</td>';
                        html += '<td>' + stream.viewer_count + '</td>';
                        html += '<td>' + stream.title + '</td>';
                        html += '</tr>';
                    });

                    html += '</table>';
                    html += '<br><a href="/">Search Again</a>';
                    res.end(html);
                });
            });
        });
    });
}

function server_shutdown() {
    console.log('Server shutting down');
    server.close(function() {
        console.log('Server closed');
        process.exit(0);
    });
}

process.on('SIGINT', server_shutdown);