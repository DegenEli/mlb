// index.js
/* ──────────────────────────────────────────────────────────────────────────
   MLB Data API – main entry point
   ──────────────────────────────────────────────────────────────────────────
   • node index.js            → start the server as usual
   • node index.js test       → run the full task list in schedule.js once, then exit
   • node index.js test2      → run the reduced task list in schedule2.js once, then exit
   ------------------------------------------------------------------------ */

const express  = require("express");
const cors     = require("cors");
const multer   = require("multer");
const path     = require("path");
const fs       = require("fs");
const { exec } = require("child_process");

const { loadJSON, loadCSV, FILE_PATHS, data } = require("./fileutils");
const { setupRoutes }                           = require("./routes");

/* ------------------------------------------------------------------ */
/* 1.  Handle CLI modes BEFORE doing any heavy startup work           */
/* ------------------------------------------------------------------ */
const arg = process.argv[2];

if (arg === "test" || arg === "test2") {
  // Dynamically require the correct scheduler
  const scheduler = require(`./${arg === "test" ? "schedule" : "schedule2"}`);

  (async () => {
    console.log(`🔧  Running tasks from ${arg === "test" ? "schedule.js" : "schedule2.js"} …`);
    await scheduler.runTasksSequentially(scheduler.tasks);
    console.log("✅  All tasks complete. Exiting.");
    process.exit(0);
  })();

  // IMPORTANT: return so the rest of the server‑startup code never runs
  return;
}

/* ------------------------------------------------------------------ */
/* 2.  Normal server startup (no special CLI mode)                     */
/* ------------------------------------------------------------------ */

const app = express();
app.use(cors());
app.use(express.json());

/* Root health‑check – Vercel / Render / Railway expect 200 here */
app.get("/", (_req, res) => {
  res.status(200).send("⚾️  MLB data API is running");
});

/* ------------------------------------------------------------------ */
/*  File‑upload endpoint                                              */
/* ------------------------------------------------------------------ */

const upload = multer({ dest: "uploads/" });

function updateData(originalname) {
  // Choose a loader based on the filename
  if (originalname === path.basename(FILE_PATHS.data.statcastCleaned)) {
    return loadCSV(FILE_PATHS.data.statcastCleaned);
  }
  if (originalname === path.basename(FILE_PATHS.data.rosters)) {
    return loadCSV(FILE_PATHS.data.rosters);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.batters)) {
    return loadJSON(FILE_PATHS.hitters.batters);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.launchSpeed)) {
    return loadJSON(FILE_PATHS.hitters.launchSpeed);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.hitterLogs)) {
    return loadJSON(FILE_PATHS.hitters.hitterLogs);
  }
  if (originalname === path.basename(FILE_PATHS.global.scheduleToday)) {
    return loadJSON(FILE_PATHS.global.scheduleToday);
  }
  if (originalname === path.basename(FILE_PATHS.global.schedule)) {
    return loadJSON(FILE_PATHS.global.schedule);
  }
  if (originalname === path.basename(FILE_PATHS.global.weatherToday)) {
    return loadJSON(FILE_PATHS.global.weatherToday);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.hitterMixVsPitcher)) {
    return loadJSON(FILE_PATHS.pitchers.hitterMixVsPitcher);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.spMix)) {
    return loadJSON(FILE_PATHS.pitchers.spMix);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.pitcherLogs)) {
    return loadJSON(FILE_PATHS.pitchers.pitcherLogs);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.pitcherStats)) {
    return loadJSON(FILE_PATHS.pitchers.pitcherStats);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.hang)) {
    return loadCSV(FILE_PATHS.pitchers.hang);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.bvp)) {
    return loadJSON(FILE_PATHS.hitters.bvp);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.pitchers2)) {
    return loadCSV(FILE_PATHS.pitchers.pitchers2);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.batterDaily)) {
    return loadJSON(FILE_PATHS.hitters.batterDaily);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.offenseAvgs)) {
    return loadJSON(FILE_PATHS.hitters.offenseAvgs);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.splits)) {
    return loadJSON(FILE_PATHS.hitters.splits);
  }
  if (originalname === path.basename(FILE_PATHS.global.odds)) {
    return loadJSON(FILE_PATHS.global.odds);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.offensiveTeamMixPlus)) {
    return loadJSON(FILE_PATHS.pitchers.offensiveTeamMixPlus);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.hotStreaks)) {
    return loadJSON(FILE_PATHS.hitters.hotStreaks);
  }
  if (originalname === path.basename(FILE_PATHS.hitters.streaklog)) {
    return loadJSON(FILE_PATHS.hitters.streaklog);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.pitchMix)) {
    return loadCSV(FILE_PATHS.pitchers.pitchMix);
  }
  if (originalname === path.basename(FILE_PATHS.pitchers.pitchMixAnalysis)) {
    return loadJSON(FILE_PATHS.pitchers.pitchMixAnalysis);
  }
  if (originalname === path.basename(FILE_PATHS.data.sheets)) {
    return loadJSON(FILE_PATHS.data.sheets);
  }
  return null; // No matching loader
}

/* Upload handler */
app.post("/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const { originalname, path: tempPath } = req.file;
  const destinationPath = path.join(__dirname, "data", originalname);

  fs.rename(tempPath, destinationPath, (err) => {
    if (err) {
      console.error("File saving error:", err);
      return res.status(500).json({ error: "File save failed" });
    }
    console.log(`✅  File ${originalname} saved successfully!`);

    const loader = updateData(originalname);
    if (!loader) {
      console.warn(`No loader for file ${originalname}`);
      return res.json({ message: "File uploaded, but no data update performed", fileName: originalname });
    }

    loader
      .then((updated) => {
        /* Map updated data into the in‑memory store */
        switch (originalname) {
          case path.basename(FILE_PATHS.data.statcastCleaned):
            data.statcastData = updated; break;
          case path.basename(FILE_PATHS.data.rosters):
            data.rosters = updated; break;
          case path.basename(FILE_PATHS.hitters.batters):
            data.battersData = updated; break;
          case path.basename(FILE_PATHS.hitters.launchSpeed):
            data.maxLaunchSpeedData = updated; break;
          case path.basename(FILE_PATHS.hitters.hitterLogs):
            data.hitterLogs = updated; break;
          case path.basename(FILE_PATHS.global.scheduleToday):
            data.scheduleToday = updated; break;
          case path.basename(FILE_PATHS.global.schedule):
            data.schedule = updated; break;
          case path.basename(FILE_PATHS.global.weatherToday):
            data.weatherToday = updated; break;
          case path.basename(FILE_PATHS.pitchers.hitterMixVsPitcher):
            data.hitterMixVsPitcher = updated; break;
          case path.basename(FILE_PATHS.pitchers.spMix):
            data.spMix = updated; break;
          case path.basename(FILE_PATHS.pitchers.pitcherLogs):
            data.pitcherLogs = updated; break;
          case path.basename(FILE_PATHS.pitchers.pitcherStats):
            data.pitcherStats = updated; break;
          case path.basename(FILE_PATHS.pitchers.hang):
            data.hangData = updated; break;
          case path.basename(FILE_PATHS.hitters.bvp):
            data.bvp = updated; break;
          case path.basename(FILE_PATHS.pitchers.pitchers2):
            data.pitchers2 = updated; break;
          case path.basename(FILE_PATHS.hitters.batterDaily):
            data.batterDaily = updated; break;
          case path.basename(FILE_PATHS.hitters.offenseAvgs):
            data.offenseAvgs = updated; break;
          case path.basename(FILE_PATHS.hitters.splits):
            data.battersSplits = updated; break;
          case path.basename(FILE_PATHS.pitchers.offensiveTeamMixPlus):
            data.offensiveTeamMixPlus = updated; break;
          case path.basename(FILE_PATHS.hitters.hotStreaks):
            data.hotStreaks = updated; break;
          case path.basename(FILE_PATHS.hitters.streaklog):
            data.streaklog = updated; break;
          case path.basename(FILE_PATHS.pitchers.pitchMix):
            data.pitchMix = updated; break;
          case path.basename(FILE_PATHS.global.odds):
            data.odds = updated; break;
          case path.basename(FILE_PATHS.pitchers.pitchMixAnalysis):
            data.pitchMixAnalysis = updated; break;
          case path.basename(FILE_PATHS.data.sheets):
            data.sheets = updated; break;
        }
        console.log(`✅  Data updated for ${originalname}`);
        res.json({ message: "File uploaded and data updated successfully", fileName: originalname });
      })
      .catch((e) => {
        console.error(`❌  Error updating data for ${originalname}:`, e);
        res.status(500).json({ error: "Data update failed" });
      });
  });
});

/* ------------------------------------------------------------------ */
/* 3.  Initial bulk load + route setup                                */
/* ------------------------------------------------------------------ */

Promise.all([
  loadCSV(FILE_PATHS.data.statcastCleaned),
  loadCSV(FILE_PATHS.data.rosters),
  loadJSON(FILE_PATHS.hitters.batters),
  loadJSON(FILE_PATHS.hitters.launchSpeed),
  loadJSON(FILE_PATHS.hitters.hitterLogs),
  loadJSON(FILE_PATHS.global.scheduleToday),
  loadJSON(FILE_PATHS.global.schedule),
  loadJSON(FILE_PATHS.global.weatherToday),
  loadJSON(FILE_PATHS.pitchers.hitterMixVsPitcher),
  loadJSON(FILE_PATHS.pitchers.spMix),
  loadJSON(FILE_PATHS.pitchers.pitcherLogs),
  loadJSON(FILE_PATHS.pitchers.pitcherStats),
  loadCSV(FILE_PATHS.pitchers.hang),
  loadJSON(FILE_PATHS.hitters.bvp),
  loadCSV(FILE_PATHS.pitchers.pitchers2),
  loadJSON(FILE_PATHS.hitters.batterDaily),
  loadJSON(FILE_PATHS.hitters.offenseAvgs),
  loadJSON(FILE_PATHS.hitters.splits),
  loadJSON(FILE_PATHS.pitchers.offensiveTeamMixPlus),
  loadJSON(FILE_PATHS.hitters.hotStreaks),
  loadJSON(FILE_PATHS.hitters.streaklog),
  loadCSV(FILE_PATHS.pitchers.pitchMix),
  loadJSON(FILE_PATHS.pitchers.pitchMixAnalysis),
  loadJSON(FILE_PATHS.data.sheets)
]).then((loaded) => {
  console.log("✅  All files loaded successfully!");

  setupRoutes(app, {
    statcastData:            loaded[0],
    rostersData:             loaded[1],
    battersData:             loaded[2],
    maxLaunchSpeedData:      loaded[3],
    hitterLogs:              loaded[4],
    scheduleTodayData:       loaded[5],
    scheduleData:            loaded[6],
    weatherTodayData:        loaded[7],
    hitterMixVsPitcherData:  loaded[8],
    spMixData:               loaded[9],
    pitcherLogs:             loaded[10],
    pitcherStats:            loaded[11],
    hangData:                loaded[12],
    bvp:                     loaded[13],
    pitchers2:               loaded[14],
    batterDaily:             loaded[15],
    offenseAvgs:            loaded[16],
    battersSplits:           loaded[17],
    offensiveTeamMixPlus:    loaded[18],
    hotStreaks:              loaded[19],
    streaklog:               loaded[20],
    pitchMix:                loaded[21],
    pitchMixAnalysis:        loaded[22],
    sheetsData:              loaded[23]
  });

  console.log("🚀  Routes setup complete!");

  /* ---------------------------------------------------------------- */
  /* 4.  Start server + odds refresh                                  */
  /* ---------------------------------------------------------------- */
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`✅  Server running on port ${PORT}`);

    /* HR‑ODDS periodic refresh */
    function runOddsRefresh() {
      console.log("[odds] Fetching latest HR‑prop odds…");
      exec("python3 pyscripts/getdata/odds_fetch.py", (err, stdout, stderr) => {
        if (err) {
          console.error("[odds] Python error:", err);
          if (stderr) console.error(stderr.trim());
          return;
        }
        if (stdout) console.log(stdout.trim());

        const latest = loadJSON(FILE_PATHS.global.odds);
        if (latest) {
          data.odds = latest;
          console.log(`[odds] Reloaded (${latest.players?.length || 0} players)`);
        }
      });
    }
    runOddsRefresh();                     // run immediately
    setInterval(runOddsRefresh, 15 * 60 * 1000); // …then every 15 min
  });
}).catch((e) => {
  console.error("❌  Error loading data:", e);
});
