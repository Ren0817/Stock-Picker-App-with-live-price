/* 
Peter Ren
Assignment 11 - Stock Ticker App
Part 2 - A multiple view application that searches company name / ticker and its price
*/

var http = require('http');
var https = require('https');
var url = require('url');
var fs = require('fs');
var MongoClient = require('mongodb').MongoClient;

var connStr = process.env.MONGO_URI;
var apiKey = process.env.ALPHA_VANTAGE_KEY;
var PORT = process.env.PORT || 8080;

/* 
   Helper function:
   Given a ticker symbol, request the current stock quote
   from Alpha Vantage and return the latest price.
*/
function getStockPrice(ticker) {
  return new Promise(function(resolve, reject) {
    var apiURL = "https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol="
      + ticker + "&apikey=" + apiKey;

    https.get(apiURL, function(apiRes) {
      var data = "";

      apiRes.on("data", function(chunk) {
        data += chunk;
      });

      apiRes.on("end", function() {
        try {
          var parsedData = JSON.parse(data);

          if (
            parsedData["Global Quote"] &&
            parsedData["Global Quote"]["05. price"]
          ) {
            resolve(parseFloat(parsedData["Global Quote"]["05. price"]).toFixed(2));
          } else {
            resolve("Price unavailable");
          }
        } catch (err) {
          reject(err);
        }
      });
    }).on("error", function(err) {
      reject(err);
    });
  });
}

http.createServer(async function (req, res) {
  var urlObj = url.parse(req.url, true);
  console.log("The url is " + req.url);
  console.log("The path is " + urlObj.pathname);

  if (urlObj.pathname == "/") {
    res.writeHead(200, {'Content-Type': 'text/html'});
    fs.readFile("home.html", function(err, data) {
      if (err) {
        res.write("Error loading home page.");
        res.end();
        return;
      }
      res.write(data);
      res.end();
    });
  }

  else if (urlObj.pathname == "/process") {
    var input = urlObj.query.searchInput;
    var type = urlObj.query.searchType;

    console.log("Entered /process");
    console.log("Input is:", input);
    console.log("Type is:", type);

    res.writeHead(200, {'Content-Type': 'text/html'});

    var client = new MongoClient(connStr);

    try {
      await client.connect();

      var db = client.db("Stock");
      var collection = db.collection("PublicCompanies");

      var query;

      if (type == "company") {
        query = { company: { $regex: input, $options: "i" } };
      } 
      else if (type == "ticker") {
        query = { ticker: input.toUpperCase() };
      } 
      else {
        res.write("<h1>Invalid search type</h1>");
        res.end();
        return;
      }

      var results = await collection.find(query).toArray();

      res.write("<h1>Search Results</h1>");

      if (results.length == 0) {
        res.write("No matching companies found.<br>");
      } else {
        for (var i = 0; i < results.length; i++) {
          var livePrice = await getStockPrice(results[i].ticker);

          res.write("Company: " + results[i].company + "<br>");
          res.write("Ticker: " + results[i].ticker + "<br>");
          res.write("Current Price: " + livePrice + "<br><br>");
        }
      }

      res.write("<a href='/'>Back to Home</a>");
      res.end();
    } 
    catch (err) {
      console.log("Error:", err);
      res.write("<h1>Something went wrong</h1>");
      res.write("<p>" + err + "</p>");
      res.end();
    } 
    finally {
      await client.close();
      console.log("Connection closed");
    }
  }

  else {
    res.writeHead(200, {'Content-Type': 'text/html'});
    res.write("Page not found.<br>");
    res.write("<a href='/'>Back to Home</a>");
    res.end();
  }

}).listen(PORT);

console.log("Server running");