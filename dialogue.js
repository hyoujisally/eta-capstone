/* ============================================================
   DIALOGUE 

   Each named node has:
     text    — what the character says
     options — buttons the visitor can press; "next" is the name
               of the node that button leads to
     action  — optional:
                 "walk"    -> she does a lap after speaking
                 "examine" -> camera pushes into her head, then
                              assets/head-contents.gif shows;
                              when it's closed (or after
                              GIF_SECONDS, if set) the node's
                              options appear
                 "music"   -> she swaps to the headphones model
                              (person_music.glb) as the line
                              starts; floating notes appear and
                              animate on their own
                 "nomusic" -> swaps back to the plain model
                              (person.glb)

   Rules:
   - The conversation always begins at the node named "start".
   - A node with NO options ends the conversation (the talk
     button returns so it can be restarted).
   - Options may point back to earlier nodes to create loops.
============================================================ */

var DIALOGUE = {
  start: {
    text: "Hi there. Are you a doctor?",
    options: [
      { label: "Sure?", next: "why" },
      { label: "....No", next: "anyway" }
    ]
  },

  why: {
    text: "I feel weird. Like something's buzzing around in my head. ",
    options: [
      { label: "Huh?", next: "issue" }
    ]
  },
  
  
  anyway: {
    text: "Well it doesn't really matter, just help me out here.\nI feel weird, like something's buzzing around in my head. ",
    options: [
      { label: "Huh?", next: "issue" }
    ]
  },

  issue: {
    text: "I don't know, but I can't really focus on my work right now.",
    options: [
      { label: "Why not?", next: "explain" }
    ]
  },

  explain: {
    text: "Well there's this thing in my head that keeps bothering me.\nI just want it to go away.\nCan you help me out here?",
    options: [
      { label: "How?", next: "agree" }
    ]
  },

  agree: {
    text: "Can you just take a look inside for me?",
    options: [
      { label: "Of course.", next: "examine" },
      { label: ".....fine.", next: "examine" }
    ]
  },

  examine: {
    text: "So? What do you see?",
    action: "examine",
    options: [
      { label: "... a lot?", next: "after" },
      { label: "I can't tell what this is.", next: "after" }
    ]
  },

  after: {
    text: "Well how do I get rid of it? I can't do work like this.",
    options: [
      { label: "Why are you so worried?", next: "worry" }
    ]
  },

  worry: {
    text: "Well how else can I do a good job?",
    options: [
      { label: "Why exactly do you want to do a good job?", next: "reason" }
    ]
  },

  reason: {
    text: "I just want to do a good job, that's why I'm here.",
    options: [
      { label: "Is that really why you're here?", next: "idk" }
    ]
  },

  idk: {
    text: "I don't really know why I'm here, but I know I want to do a good job.",
    options: [
      { label: "Hm maybe you should think about that", next: "answer" }
    ]
  },


    answer: {
    text: "I don't know what you're talking about.",
    options: [
      {label: "Why are you here?", next: "answer2" }
    ]
  },

  answer2: {
    text: "I don't know why, I just know I want to be.",
    options: [
      {label: "...hm", next: "ok" }
    ]
  },

  ok: {
    text: "I don't have the time for this!!! I just need to get back to work, just help me out here.",
    options: [
      { label: "Okay okay give me a second.", next: "find" }
    ]
  },

  find: {
    text: "Do you see something now?",
    action: "examine",
    options: [
      { label: "Wait what's this?", next: "found" }
    ]
  },

  found: {
    text: "?",
    options: [
      { label: "I found..headphones?", next: "headphones" }
    ]
  },

  headphones: {
    text: "Oh, I thought I lost those.",
    options: [
      { label: "I think there's something playing", next: "confirm" }
    ]
  },

  confirm: {
    text: "There is?",
    options: [
      { label: "Yea, put them on", next: "wear" }
    ]
  },

  wear: {
    text: "Huh it is playing something. I really like this song.",
    action: "music",
    options: [
      { label: "Yea it's a good song", next: "affirm" }
    ]
  },


  affirm: {
    text: "I guess everyone's head is full of something.",
    options: [
      {label: "Yea that's normal", next: "affirm2" }
    ]
  },

  affirm2: {
    text: "...",
    options: [
      {label: "Don't let it bother you too much.", next: "affirm3" }
    ]
  },

  affirm3: {
    text: "...what if the buzzing doesn't go away?",
    options: [
      {label: "I think you'll be ok", next: "yea" }
    ]
  },

  yea: {
    text: "Yea, I will be.",
    options: [
      {label: "...", next: "yea2" }
    ]
  },

  yea2: {
    text: "...",
    options: [
      {label: "Do you know why you're here now?", next: "yea3" }
    ]
  },

  yea3: {
    text: "I really like this song",
    options: [
      {label: "I'll take that answer", next: "bye" }
    ]
  },

  bye: {
    text: "I think I'll go back to work now.",
    options: [
      {label: "I'll see you again at some point", next: "bye2" }
    ]
  },

  bye2: {
    text: "Yea, probably.",
    nextStart: "start2"   // once this convo ends, "Talk" will begin here next time
  },

  /* ---------------- second conversation ----------------
     Runs the next time "Talk" is pressed after bye2. The
     headphones/music head persists automatically since no
     node here uses "nomusic".
  ------------------------------------------------------- */

  start2: {
    text: "Oh, you're back.",
    options: [
      { label: "Yeah.", next: "still_playing" }
    ]
  },

  still_playing: {
    text: "This song still hasn't stopped, by the way.",
    options: [
      { label: "Does that bother you?", next: "bother2" }
    ]
  },

  bother2: {
    text: "No, actually. I think I needed it.",
    options: [
      { label: "Good.", next: "bye3" }
    ]
  },

  bye3: {
    text: "Anyway. Back to work."
  }

};