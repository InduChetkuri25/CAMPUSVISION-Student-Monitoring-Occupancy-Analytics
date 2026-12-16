self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate")
    event.respondWith(
      fetch(event.request).catch(
        () => new Response("Connect to the network to open CampusVision."),
      ),
    );
});
