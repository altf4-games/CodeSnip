const express = require("express");
const app = express();
const { sql } = require("@vercel/postgres");
const cors = require("cors");
const cloudinary = require("cloudinary").v2;

app.use(express.json({ limit: "3mb" }));
app.use(cors());
app.use(express.static("public"));
require("dotenv").config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

app.post("/send", async (req, res) => {
  await set_test_data(req.body.id, req.body.body);
  res.json({ status: "ok" });
});

app.get(`/raw/:id`, async (req, res) => {
  try {
    const id = req.params.id;
    const data = await get_test_data(id);
    if (!data || !data.rows || data.rows.length === 0) {
      res.status(404).send("Data not found");
      return;
    }
    res.type("text/plain");
    res.send(data.rows[0].body);
  } catch (error) {
    console.error("Error retrieving data:", error);
    res.status(500).send("Internal Server Error");
  }
});

app.post(`/docs`, async (req, res) => {
  try {
    const { id, fileData, resourceType } = req.body;

    if (!id) {
      res.status(400).json({ error: "No ID provided" });
      return;
    }

    if (!fileData) {
      res.status(400).json({ error: "No file data provided" });
      return;
    }

    const options = {
      use_filename: true,
      unique_filename: false,
      overwrite: true,
      resource_type: resourceType || "auto",
    };

    // Upload the file to Cloudinary
    const result = await cloudinary.uploader.upload(fileData, options);
    console.log(result);

    // Store the Cloudinary URL in the database with the integer ID
    await set_doc_data(id, result.secure_url);

    res.json({
      success: true,
      id: id,
      url: result.secure_url,
      resource_type: result.resource_type,
      format: result.format,
    });
  } catch (error) {
    console.error("Error uploading to Cloudinary:", error);
    res.status(500).json({ error: "Failed to upload file" });
  }
});

app.get(`/docs/:id`, async (req, res) => {
  try {
    const id = req.params.id;
    const data = await get_doc_data(id);

    if (!data || !data.rows || data.rows.length === 0) {
      res.status(404).send("Document not found");
      return;
    }

    // Redirect to the Cloudinary URL
    res.redirect(data.rows[0].link);
  } catch (error) {
    console.error("Error retrieving document:", error);
    res.status(500).send("Internal Server Error");
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server started on port:${PORT}`);
});

const get_test_data = async (id) => {
  const { rows } = await sql`SELECT body FROM DB WHERE id = ${id};`;
  return { rows };
};

const set_test_data = async (id, data) => {
  await sql`CREATE TABLE IF NOT EXISTS DB (id SERIAL PRIMARY KEY, body TEXT);`;
  await sql`INSERT INTO DB (id, body) VALUES (${id}, ${data});`;
};

const get_doc_data = async (id) => {
  const { rows } = await sql`SELECT link FROM DB WHERE id = ${id};`;
  return { rows };
};

const set_doc_data = async (id, link) => {
  await sql`CREATE TABLE IF NOT EXISTS DB (id SERIAL PRIMARY KEY, body TEXT, link TEXT);`;
  await sql`INSERT INTO DB (id, link) VALUES (${id}, ${link}) 
            ON CONFLICT (id) DO UPDATE SET link = ${link};`;
};
