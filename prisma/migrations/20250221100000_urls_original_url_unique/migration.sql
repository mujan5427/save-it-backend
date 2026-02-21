-- CreateIndex: prevent duplicate Url rows for same original_url (avoids race in createBookmark + duplicate queue messages)
CREATE UNIQUE INDEX "urls_original_url_key" ON "urls"("original_url");
