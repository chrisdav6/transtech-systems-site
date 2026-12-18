// Asynchronously load the Google Maps JavaScript API
var script = document.createElement("script");
script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(window.googleMapsApiKey)}&loading=async&callback=initMap`;
script.async = true;
document.body.appendChild(script);

async function initMap() {
  const { AdvancedMarkerElement, PinElement } =
    await google.maps.importLibrary("marker");

  var map;

  var mapOptions = {
    center: {
      lat: 39,
      lng: -94.5,
    },
    zoom: 4.3,
    mapId: "82d73db768f1e83e40076e35",
    mapTypeId: "roadmap",
    scrollwheel: false,
  };

  // Display a map on the page
  (function () {
    map = new google.maps.Map(document.getElementById("map"), mapOptions);
  })();

  // Map Marker Locations
  var markers = [
    //['CAPA, Pinehurst, NC', 35.189523, -79.462592],
    ["MAPA, Bangor, ME", 44.831204, -68.781424],
    // ['NACE 2026, Arlington, TX', 32.72627, -96.110463],
    // ['RPUG 2026, Pittsburgh, PA', 40.433366, -79.995863],
    // ['CalAPA Fall, Sacramento, CA', 38.613259, -121.471408],
    // ['CalAPA Spring, Pomona, CA', 34.053067, -117.749428],
    // ['Tacera, College Station, TX', 30.623946, -96.319299],
    ["CalCima, La Quinta, CA", 33.665287, -116.25644],
    // ['Intermat ASEAN, Bangkok, Thailand', 13.588022, 100.580894],
    // ['AASHTO Annual Meeting, Philadelphia, PA', 39.95585, -75.164579],
    // ['NCAUPG, Indianapolis , IN', 39.778201, -86.157126],
    // ['SEAUPG, Oklahoma City, OK', 35.441408, -97.540307],
    // ['BATT Lab Open House, Richmond, KY', 37.738889, -84.291252],
    // ['IAPAs 2nd Annual Golf Outing, Morris, IL', 41.378384, -88.427807],
    // ["APAI, Muncie, IN", 40.206962, -85.393312],
    // ['APAI Summer, South Bend, IN', 41.674956, -86.255116],
    ["TRB, Washington D.C.", 38.911744, -77.018697],
    ["PAPA, Hershey, PA", 40.284559, -75.947767],
    ["MAPA, Columbia, MO", 38.948857, -92.334012],
    // ['RMACES, Denver, CO', 39.771474, -104.806882],
    // ['APAM, Mt. Pleasant, MI', 43.596119, -84.773506],
    // ['Utah Asphalt Conference, Sandy, UT', 40.566145, -111.841571],
    // ['IAPA Annual Conference, Springfield, IL', 39.786973, -89.652644],
    ["World of Asphalt, New Orleans, LA", 29.942845, -90.409834],
    ["NCAT Test Track Conference, Auburn, AL", 32.620384, -85.473941],
    // ["Ohio Asphalt Expo, Columbus, OH", 40.172691, -82.995966],
    // ['Ohio Asphalt Paving Conference, Columbus, OH', 40.139683, -82.976837],
    ["TXAPA, San Antonio, TX", 29.462161, -98.223925],
    // ['SWACES, Albuquerque, NM', 35.115518, -106.593363],
    // ['Highways USA Conference, Dallas, TX', 32.798137, -96.806722],
    // ['RMAUPG 30th Annual Conference, Reno, NV', 39.545669, -119.806902],
    // ['TXAPA Quarterly Membership Meeting, Buda, TX', 30.068213, -97.830459],
    // ['APAI Golf Outing, Angola, IN', 41.630486, -85.01596],
    ["NAPA Midyear Meeting, Santa Ana, NM", 35.352682, -107.292403],
    ["AASHTO - Materials and Pavement, Omaha, NE", 41.270187, -96.008844],
    // ['ISIC North American Conference, Louisville, KY', 38.205992, -85.634459],
    // [
    //   'International Symposium Towards Holistic Roads and Beyond, Bangkok, Thailand',
    //   13.588022,
    //   100.5808,
    // ],
    // ['NAPA Annual Meeting, Miami, FL', 25.768192, -80.195353],
    ["Pave/X 2027, Savannah, GA", 32.069601, -81.09446],
    // ['Greater Iowa Asphalt Conference, Des Moines, IA', 41.590298, -93.625914],
    ["PAIKY 2027 Winter Training, Louisville, KY", 38.203105, -84.631109],
    // ['National Pavement Expo, Tampa, FL', 27.940479, -82.455074],
    ["TXAPA MAPS Conference, McAllen, TX", 26.231935, -98.238636],
    ["TXAPA MAPS Conference, Lubbock, TX", 33.581536, -101.876482],
    // ['TML Annual Conference, Fort Worth, TX', 32.736147, -97.327084],
    // ['NEAUPG, Nashua, NH', 42.749936, -71.474044],
    // ["WAPA, Wisconsin Dells, WI", 43.625082, -89.775456],
    // ['Minnesota Asphalt Conference, Prior Lake, MN', 44.722574, -93.436505],
    // ['Missouri S&T Asphalt Conference, Rolla, MO', 37.947304, -91.768538],
    // [
    //   '63rd Illinois Bituminous Paving Conference, Champaign, IL',
    //   40.109752,
    //   -88.260804,
    // ],
    ["ConExpo, Las Vegas, Nevada", 36.161515, -115.161274],
  ];

  // Info Window Content
  var infoWindowContent = [
    // CAPA
    // [
    // 	'<div class="map-text">' +
    // 	'<img class="d-block mb-3" width="100" src="../img/capa-logo.png">' +
    // 	'<span>CAPA</span><br>' +
    // 	'<hr>' +
    // 	'Pinehurst, NC<br>' +
    // 	'April 1-3, 2020<br>' +
    // 	'<p><a class="link" href="http://www.carolinaasphalt.org/aws/CAPA/pt/sp/calendar" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    // 	'</div>'
    // ],

    // MAPA (Maine)
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/maine-logo.png">' +
        "<span>MAPA</span><br>" +
        "<hr>" +
        "Bangor, ME<br>" +
        "April 6-7, 2027<br>" +
        '<p><a class="link" href="https://maine-apa.org/paving-seminar" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    // NACE
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/naceLogo.png">' +
    //     '<span>NACE 2026 Annual Conference</span><br>' +
    //     '<hr>' +
    //     'Arlington, TX<br>' +
    //     'April 12-15, 2026<br>' +
    //     '<p><a class="link" href="https://www.countyengineers.org/future-meetings" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // RPUG
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/RPUGLogo.png">' +
    //     '<span>RPUG 2026</span><br>' +
    //     '<hr>' +
    //     'Pittsburgh, PA<br>' +
    //     'April 28-May 1, 2026<br>' +
    //     '<p><a class="link" href="https://rpug.org" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //CalAPA Fall
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/calapa-logo.png">' +
    //     '<span>CalAPA Fall Conference</span><br>' +
    //     '<hr>' +
    //     'Sacramento, CA<br>' +
    //     'October 23-25, 2024<br>' +
    //     '<p><a class="link" href="https://www.calapa.net/conferences.html" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //CalAPA Spring
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/calapa-logo.png">' +
    //     '<span>CalAPA Spring Conference</span><br>' +
    //     '<hr>' +
    //     'Pomona, CA<br>' +
    //     'February 25-26, 2025<br>' +
    //     '<p><a class="link" href="https://www.calapa.net/conferences.html" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //Tacera Fall Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/taceraLogo.png">' +
    //     '<span>TACERA Fall Conference - Booth #201</span><br>' +
    //     '<hr>' +
    //     'College Station, TX<br>' +
    //     'October 24-26, 2023<br>' +
    //     '<p><a class="link" href="https://tacera1.org" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //CalCima Education Conference
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/calcimaLogo.png">' +
        "<span>2027 CalCima Education Conference</span><br>" +
        "<hr>" +
        "La Quinta, CA<br>" +
        "November 16-19, 2027<br>" +
        '<p><a class="link" href="https://calcima.org/events/EventDetails.aspx?id=2085045&group=" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    //Intermat ASEAN
    // [
    // 	'<div class="map-text">' +
    // 	'<img class="d-block mb-3" width="100" src="../img/intermat-asean-logo.png">' +
    // 	'<span>Intermat ASEAN</span><br>' +
    // 	'<hr>' +
    // 	'Bangkok, Thailand<br>' +
    // 	'September 9-11, 2020<br>' +
    // 	'<p><a class="link" href="https://asean.intermatconstruction.com" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    // 	'</div>'
    // ],

    // AASHTO Annual Meeting
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/aashtoLogo.png">' +
    //     '<span>AASHTO Annual Meeting</span><br>' +
    //     '<hr>' +
    //     'Philadelphia, PA<br>' +
    //     'October 29-November 1, 2024<br>' +
    //     '<p><a class="link" href="https://transportation.org/meetings/meetings" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // NCAUPG
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/NCAUPGLogo.png">' +
    //     '<span>NCAUPG</span><br>' +
    //     '<hr>' +
    //     'Indianapolis , IN<br>' +
    //     'November 12-14, 2024<br>' +
    //     '<p><a class="link" href="https://engineering.purdue.edu/~ncaupg" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // SEAUPG
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/seaupg-logo.png">' +
    //     '<span>SEAUPG 2026</span><br>' +
    //     '<hr>' +
    //     'Oklahoma City, OK<br>' +
    //     'November 17-19, 2026<br>' +
    //     '<p><a class="link" href="https://saug.memberclicks.net" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // BATT Lab Open House
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/BattLabLogo.png">' +
    //     '<span>BATT Lab Open House</span><br>' +
    //     '<hr>' +
    //     'Richmond, KY<br>' +
    //     'May 24, 2022<br>' +
    //     '<p><a class="link" href="https://www.blankenshipasphalttech.com/batt-lab-news" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // Illinois Asphalt Golf Outing
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/illinois-asphalt-logo.png">' +
    //     '<span>IAPAs 2nd Annual Golf Outing</span><br>' +
    //     '<hr>' +
    //     'Morris, IL<br>' +
    //     'June 7, 2022<br>' +
    //     '<p><a class="link" href="https://www.il-asphalt.org" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // APAI
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/apai2025.png">' +
    //     "<span>APAI Winter Conference</span><br>" +
    //     "<hr>" +
    //     "Muncie, IN<br>" +
    //     "December 9-11, 2026<br>" +
    //     '<p><a class="link" href="https://www.asphaltindiana.org/conference" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     "</div>",
    // ],

    // APAI Joint Summer Meeting
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/apai-logo.png">' +
    //     '<span>APAI/IMAA Joint Summer Meeting</span><br>' +
    //     '<hr>' +
    //     'South Bend, IN<br>' +
    //     'July 15-17, 2022<br>' +
    //     '<p><a class="link" href="https://mms.asphaltindiana.org//Calendar/moreinfo.php?eventid=69410" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // TRB
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/trb-logo.png">' +
        '<span>TRB 106th Annual Meeting - <a class="link" href="https://events.jspargo.com/TRB27/Public/Eventmap.aspx?EventId=897&MapID=1192&MapItBooth=724&shExhList=1&shMode=E" target="_blank">Booth #724</a></span><br>' +
        "<hr>" +
        "Washington D.C.<br>" +
        "January 10-14, 2027<br>" +
        '<p><a class="link" href="http://www.trb.org/AnnualMeeting/AnnualMeeting.aspx" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    // PAPA
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/penn-asphalt-logo.png">' +
        "<span>67th Annual PAPA Conference - Booth #18</span><br>" +
        "<hr>" +
        "Hershey, PA<br>" +
        "January 18-20, 2027<br>" +
        '<p><a class="link" href="https://www.pa-asphalt.org/events/papa-events/papa-main-events/188-2027-67th-annual-papa-conference" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    // MAPA (Missouri)
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/mapa-logo.png">' +
        "<span>37th Annual MAPA Conference</span><br>" +
        "<hr>" +
        "Columbia, MO<br>" +
        "January 4-6, 2027<br>" +
        '<p><a class="link" href="https://moasphalt.org/mapa-events/annual-conference" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    // RMACES
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/rmaces-logo.png">' +
    //     '<span>RMACES</span><br>' +
    //     '<hr>' +
    //     'Denver, CO<br>' +
    //     'February 12-13, 2026<br>' +
    //     '<p><a class="link" href="http://www.rmaces.org" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //APAM
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/michigan-asphalt-logo.png">' +
    //     '<span>APAM&apos;s Annual Paving Conference</span><br>' +
    //     '<hr>' +
    //     'Mt. Pleasant, MI<br>' +
    //     'February 24-25, 2027<br>' +
    //     '<p><a class="link" href="https://mms.apa-mi.org//Calendar/moreinfo.php?org_id=APAM&eventid=221921" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //Utah Asphalt Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/utah-asphalt-logo.png">' +
    //     '<span>2026 Utah Asphalt Conference</span><br>' +
    //     '<hr>' +
    //     'Sandy, UT<br>' +
    //     'February 18-19, 2026<br>' +
    //     '<p><a class="link" href="https://members.utahasphalt.org/events/Details/uapa-2026-asphalt-conference-1343185?sourceTypeId=Website" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // Illinois Asphalt Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/illinois-asphalt-logo.png">' +
    //     '<span>2024 IAPA Annual Conference</span><br>' +
    //     '<hr>' +
    //     'Springfield, IL<br>' +
    //     'March 11-12, 2024<br>' +
    //     '<p><a class="link" href="https://www.il-asphalt.org/membership/annual-convention/details" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // World of Asphalt
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/woa-logo-2027.png">' +
        '<span>World of Asphalt 2027 - <a class="link" href="https://woaagg127.mapyourshow.com/8_0/floorplan/?hallID=A&selectedBooth=booth%7E1055&level=1" target="_blank">Booth #1055</a></span><br>' +
        "<hr>" +
        "New Orleans, LA<br>" +
        "March 15-17, 2027<br>" +
        '<p><a class="link" href="http://www.worldofasphalt.com" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    // NCAT Test Track Conference
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/ncat-conference.png">' +
        "<span>NCAT Test Track Conference - Booth #19</span><br>" +
        "<hr>" +
        "Auburn, AL<br>" +
        "May 11-13, 2027<br>" +
        '<p><a class="link" href="http://eng.auburn.edu/research/centers/ncat/testtrack/conference.html" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    //Ohio Asphalt Expo
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/ohio-logo.png">' +
    //     "<span>Ohio Asphalt Expo</span><br>" +
    //     "<hr>" +
    //     "Columbus, OH<br>" +
    //     "March 2-3, 2027<br>" +
    //     '<p><a class="link" href="https://www.flexiblepavements.org/OhioAsphaltExpo" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     "</div>",
    // ],

    //Ohio Asphalt Paving Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/ohio-logo.png">' +
    //     '<span>Ohio Asphalt Paving Conference</span><br>' +
    //     '<hr>' +
    //     'Columbus, OH<br>' +
    //     'February 7, 2024<br>' +
    //     '<p><a class="link" href="https://www.flexiblepavements.org" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //TXAPA
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/txapa-logo.png">' +
        "<span>TXAPAs 52nd Annual Meeting</span><br>" +
        "<hr>" +
        "San Antonio, TX<br>" +
        "September 13-16, 2027<br>" +
        '<p><a class="link" href="https://texasasphalt.org/events/2027-txapa-annual-meeting" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    //New Mexico SWACES
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/NewMexicoAsphalt.png">' +
    //     '<span>SWACES - Booth #D8</span><br>' +
    //     '<hr>' +
    //     'Albuquerque, NM<br>' +
    //     'October 28-29, 2026<br>' +
    //     '<p><a class="link" href="https://apanm.org/swaces" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //Highways USA Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/highwaysUSALogo.png">' +
    //     '<span>Highways USA Conference</span><br>' +
    //     '<hr>' +
    //     'Dallas, TX<br>' +
    //     'October 4-5, 2023<br>' +
    //     '<p><a class="link" href="https://www.terrapinn.com/exhibition/highways-usa/index.stm" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //Rocky Mountain Asphalt
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/colorado-asphalt-logo.png">' +
    //     '<span>RMAUPG 30th Annual Conference</span><br>' +
    //     '<hr>' +
    //     'Reno, NV<br>' +
    //     'October 12-13, 2022<br>' +
    //     '<p><a class="link" href="https://www.co-asphalt.com" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //TXAPA Quarterly Membership Meeting
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/txapa-logo.png">' +
    //     '<span>TXAPA Quarterly Membership Meeting</span><br>' +
    //     '<hr>' +
    //     'Buda, TX<br>' +
    //     'April 20, 2022<br>' +
    //     '<p><a class="link" href="https://www.texasasphalt.org/ev_calendar_day.asp?date=4/20/2022&eventid=284" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // APAI Golf Outing
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/apai-logo.png">' +
    //     '<span>APAI Trine University Golf Outing</span><br>' +
    //     '<hr>' +
    //     'Angola, IN<br>' +
    //     'June 17, 2022<br>' +
    //     '<p><a class="link" href="https://mms.asphaltindiana.org//Calendar/moreinfo.php?eventid=69408" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //NAPA Midyear Meeting
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/napa-logo.png">' +
        "<span>NAPA Midyear Meeting</span><br>" +
        "<hr>" +
        "Santa Ana, NM<br>" +
        "July 18-21, 2027<br>" +
        '<p><a class="link" href="https://www.asphaltpavement.org/events/midyear" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    // AASHTO Materials and Pavement
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/aashtoLogo.png">' +
        "<span>2027 AASHTO - Materials and Pavement</span><br>" +
        "<hr>" +
        "Omaha, NE<br>" +
        "August 9-13, 2027<br>" +
        '<p><a class="link" href="https://transportation.org/materials" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    // ISIC
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/ISIC.png">' +
    //     '<span>2026 ISIC North American Conference</span><br>' +
    //     '<hr>' +
    //     'Louisville, KY<br>' +
    //     'August 24-26, 2026<br>' +
    //     '<p><a class="link" href="https://is-ic.org/conferences/isic-local-chapter-meetings/2026-isic-northamerican-conference" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // International Symposium Towards Holistic Roads and Beyond
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/rathLogo.png">' +
    //     '<span>International Symposium Towards Holistic Roads and Beyond</span><br>' +
    //     '<hr>' +
    //     'Bangkok, Thailand<br>' +
    //     'September 4-5, 2025<br>' +
    //     '<p><a class="link" href="https://www.roadassothai.com/news/931" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //NAPA Annual Meeting
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/napa-logo.png">' +
    //     '<span>NAPA 2027 Annual Meeting</span><br>' +
    //     '<hr>' +
    //     'Miami, FL<br>' +
    //     'February 8-11, 2027<br>' +
    //     '<p><a class="link" href="https://www.asphaltpavement.org/programs/napa-events/napa-annual-meeting" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //Pave/X
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/pavex.png">' +
        "<span>Pave/X 2027 - Booth #1519</span><br>" +
        "<hr>" +
        "Savannah, GA<br>" +
        "January 25-27, 2027<br>" +
        '<p><a class="link" href="https://www.pavexshow.com/" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    //Greater Iowa Asphalt Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/iowa-asphalt-logo.png">' +
    //     '<span>2024 Greater Iowa Asphalt Conference</span><br>' +
    //     '<hr>' +
    //     'Des Moines, IA<br>' +
    //     'March 6-8, 2024<br>' +
    //     '<p><a class="link" href="https://www.apai.net/events.aspx" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //PAIKY Winter Training
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/paiky-logo.png">' +
        "<span>PAIKY 2027 Winter Training School - Booth #27</span><br>" +
        "<hr>" +
        "Louisville, KY<br>" +
        "March 3-5, 2027<br>" +
        '<p><a class="link" href="https://www.paiky.org" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    // Pavement Expo
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/pavement-expo-logo.png">' +
    //     '<span>National Pavement Expo</span><br>' +
    //     '<hr>' +
    //     'Tampa, FL<br>' +
    //     'January 15-17, 2025<br>' +
    //     '<p><a class="link" href="https://www.nationalpavementexpo.com" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    //TXAPA Maps - McAllen
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/txapa-maps-logo.png">' +
        "<span>TXAPA Maps Conference</span><br>" +
        "<hr>" +
        "McAllen, TX<br>" +
        "march 31-April 1, 2027<br>" +
        '<p><a class="link" href="https://texasasphalt.org/maps" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    //TXAPA Maps - Lubbock
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/txapa-maps-logo.png">' +
        "<span>TXAPA Maps Conference</span><br>" +
        "<hr>" +
        "Lubbock, TX<br>" +
        "June 23-24, 2027<br>" +
        '<p><a class="link" href="https://texasasphalt.org/maps" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],

    //Texas Municipal League
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/tml-logo.png">' +
    //     '<span>TML Annual Conference</span><br>' +
    //     '<hr>' +
    //     'Fort Worth, TX<br>' +
    //     'October 29-31, 2025<br>' +
    //     '<p><a class="link" href="https://tmlexhibits.org" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // NEAUPG
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/neaupg-logo.png">' +
    //     '<span>NEAUPG Fall Meeting</span><br>' +
    //     '<hr>' +
    //     'Nashua, NH<br>' +
    //     'October 21-22, 2026<br>' +
    //     '<p><a class="link" href="http://www.neaupg.uconn.edu/meetingsevents" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // WAPA
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/wisconsin-asphalt-logo.png">' +
    //     "<span>WAPA 67th Annual Conference</span><br>" +
    //     "<hr>" +
    //     "Wisconsin Dells, WI<br>" +
    //     "December 1-2, 2026<br>" +
    //     '<p><a class="link" href="https://www.wispave.org/wapas-67th-annual-conference-and-business-meeting" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     "</div>",
    // ],

    // Minnesota Asphalt Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/mn-logo.png">' +
    //     "<span>2026 Minnesota Asphalt Conference</span><br>" +
    //     "<hr>" +
    //     "Prior Lake, MN<br>" +
    //     "November 30-December 1, 2026<br>" +
    //     '<p><a class="link" href="https://www.asphaltisbest.com/events/2026-annual-meeting" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     "</div>",
    // ],

    // Missouri S&T Asphalt Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/missourisandt.png">' +
    //     '<span>Missouri S&T Asphalt Conference</span><br>' +
    //     '<hr>' +
    //     'Rolla, MO<br>' +
    //     'December 6-7, 2022<br>' +
    //     '<p><a class="link" href="https://asphalt.mst.edu" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // Illinois Bituminous Conference
    // [
    //   '<div class="map-text">' +
    //     '<img class="d-block mb-3" width="100" src="../img/illinois-bituminous-logo.png">' +
    //     '<span>63rd Illinois Bituminous Paving Conference</span><br>' +
    //     '<hr>' +
    //     'Champaign, IL<br>' +
    //     'December 6-7, 2022<br>' +
    //     '<p><a class="link" href="https://ict.illinois.edu/outreach/bituminous" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
    //     '</div>',
    // ],

    // ConExpo
    [
      '<div class="map-text">' +
        '<img class="d-block mb-3" width="100" src="../img/conexpo-logo.png">' +
        "<span>ConExpo</span><br>" +
        "<hr>" +
        "Las Vegas, NV<br>" +
        "March 13-17, 2029<br>" +
        '<p><a class="link" href="http://www.conexpoconagg.com" target="_blank"><i class="fab fa-chrome"></i> Visit Website</a></p>' +
        "</div>",
    ],
  ];

  // Display multiple markers on a map
  var infoWindow = new google.maps.InfoWindow(),
    marker,
    i;

  // Loop through our array of markers & place each one on the map
  for (var i = 0; i < markers.length; i++) {
    var position = new google.maps.LatLng(markers[i][1], markers[i][2]);

    const pin = new PinElement();

    // Prepare the pin for a staggered drop animation
    pin.classList.add("tradeshow-marker-drop");
    pin.style.animationDelay = `${i * 80}ms`;

    marker = new AdvancedMarkerElement({
      position: position,
      map: map,
      title: markers[i][0],
      content: pin,
    });

    // Enable marker interaction
    marker.gmpClickable = true;

    // Open the corresponding tradeshow information window
    marker.addEventListener(
      "gmp-click",
      (function (marker, i) {
        return function () {
          infoWindow.setContent(infoWindowContent[i][0]);
          infoWindow.open({
            map: map,
            anchor: marker,
          });
        };
      })(marker, i),
    );
  }
}

// Add the tradeshow marker drop animation styles
const tradeshowMarkerStyles = document.createElement("style");

tradeshowMarkerStyles.textContent = `
  @keyframes tradeshowMarkerDrop {
    0% {
      opacity: 0;
      transform: translateY(-45px);
    }

    70% {
      opacity: 1;
      transform: translateY(5px);
    }

    85% {
      transform: translateY(-3px);
    }

    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .tradeshow-marker-drop {
    opacity: 0;
    animation: tradeshowMarkerDrop 650ms ease-out forwards;
  }

  @media (prefers-reduced-motion: reduce) {
    .tradeshow-marker-drop {
      opacity: 1;
      animation: none;
    }
  }
`;

document.head.appendChild(tradeshowMarkerStyles);
