require("dotenv").config();

const path = require("path");
const fs = require("fs");
const express = require("express");
const bodyParser = require("body-parser");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const csrf = require("csurf");
const flash = require("connect-flash");
const multer = require("multer");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");
const methodOverride = require("method-override");

const errorController = require("./controllers/error");
const User = require("./models/user");

const MONGODB_URI = `mongodb://${process.env.MONGO_USER}:${process.env.MONGO_PASSWORD}@ac-el85mbh-shard-00-00.xdyiwud.mongodb.net:27017,ac-el85mbh-shard-00-01.xdyiwud.mongodb.net:27017,ac-el85mbh-shard-00-02.xdyiwud.mongodb.net:27017/${process.env.MONGO_DEFAULT_DATABASE}?ssl=true&replicaSet=atlas-drejqh-shard-0&authSource=admin&retryWrites=true&w=majority`;

const app = express();

/* ---------------- SESSION STORE ---------------- */
const store = MongoStore.create({
  mongoUrl: MONGODB_URI,
});

/* ---------------- FILE UPLOAD ---------------- */
const fileStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "images");
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname);
  },
});

const fileFilter = (req, file, cb) => {
  if (
    file.mimetype === "image/png" ||
    file.mimetype === "image/jpg" ||
    file.mimetype === "image/jpeg"
  ) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

/* ---------------- VIEW ENGINE ---------------- */
app.set("view engine", "ejs");
app.set("views", "views");

/* ---------------- ROUTES ---------------- */
const adminRoutes = require("./routes/admin");
const shopRoutes = require("./routes/shop");
const authRoutes = require("./routes/auth");

const accessLogStream = require("fs").createWriteStream(
  path.join(__dirname, "access.log"),
  { flags: "a" },
);

/* ---------------- MORGAN (IMPORTANT: BEFORE ALL OTHER MIDDLEWARE) ---------------- */
app.use(morgan("combined", { stream: accessLogStream }));

/* ---------------- HELMET ---------------- */
app.use(helmet());

/* ---------------- COMPRESSION ---------------- */
app.use(compression());


/* ---------------- BASIC MIDDLEWARE ---------------- */
app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/images", express.static(path.join(__dirname, "images")));

/* ---------------- SESSION ---------------- */
app.use(
  session({
    secret: "my secret",
    resave: false,
    saveUninitialized: false,
    store: store,
  }),
);

/* ---------------- METHOD OVERRIDE ---------------- */
app.use(methodOverride("_method"));

/* ---------------- MULTER (IMPORTANT: AFTER SESSION) ---------------- */
app.use(multer({ storage: fileStorage, fileFilter }).single("image"));

/* ---------------- CSRF ---------------- */
app.use(csrf());

/* ---------------- GLOBAL LOCALS ---------------- */
app.use((req, res, next) => {
  res.locals.isAuthenticated = req.session?.isLoggedIn || false;
  res.locals.csrfToken = req.csrfToken();
  next();
});

/* ---------------- FLASH ---------------- */
app.use(flash());

/* ---------------- USER ATTACH ---------------- */
app.use((req, res, next) => {
  if (!req.session?.user) {
    return next();
  }

  User.findById(req.session.user._id)
    .then((user) => {
      if (!user) return next();
      req.user = user;
      next();
    })
    .catch((err) => next(err));
});

/* ---------------- ROUTES ---------------- */
app.use("/admin", adminRoutes);
app.use(shopRoutes);
app.use(authRoutes);

/* ---------------- PAGES ---------------- */
app.get("/500", errorController.get500);

app.use(errorController.get404);

/* ---------------- ERROR HANDLER ---------------- */
app.use((error, req, res, next) => {
  console.log(error);

  res.status(500).render("500", {
    pageTitle: "Error!",
    path: "/500",
    isAuthenticated: req.session?.isLoggedIn || false,
  });
});

/* ---------------- DB ---------------- */
mongoose
  .connect(MONGODB_URI)
  .then(() => {
    app.listen(process.env.PORT || 3000);
  })
  .catch((err) => console.log(err));
