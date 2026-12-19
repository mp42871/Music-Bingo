/**
 * Built-in genre lists for play-it-yourself games: "Artist - Title[ | year][ | E]" (E = explicit lyrics).
 * Country, rock, hip-hop and R&B are also cut by year (90s Country, 80s Rock…), so every line in those has a year.
 */
export const GENRE_LISTS: Record<string, string> = {
  country: `
Johnny Cash - Ring of Fire | 1963
Johnny Cash - Folsom Prison Blues | 1955
Patsy Cline - Crazy | 1961
Dolly Parton - Jolene | 1973
Dolly Parton - 9 to 5 | 1980
Willie Nelson - On the Road Again | 1980
Kenny Rogers - The Gambler | 1978
John Denver - Take Me Home, Country Roads | 1971
Glen Campbell - Rhinestone Cowboy | 1975
Alabama - Mountain Music | 1982
Garth Brooks - Friends in Low Places | 1990
Garth Brooks - The Thunder Rolls | 1991
Garth Brooks - The Dance | 1990
Garth Brooks - Callin' Baton Rouge | 1994
Brooks & Dunn - Boot Scootin' Boogie | 1992
Brooks & Dunn - Neon Moon | 1992
Billy Ray Cyrus - Achy Breaky Heart | 1992
Shania Twain - Any Man of Mine | 1995
Shania Twain - You're Still the One | 1998
Shania Twain - Man! I Feel Like a Woman! | 1999
Shania Twain - That Don't Impress Me Much | 1998
Faith Hill - This Kiss | 1998
Faith Hill - Breathe | 1999
Tim McGraw - Indian Outlaw | 1994
Tim McGraw - Don't Take the Girl | 1994
Alan Jackson - Chattahoochee | 1993
Alan Jackson - Gone Country | 1994
George Strait - Check Yes or No | 1995
George Strait - Carrying Your Love with Me | 1997
Reba McEntire - Fancy | 1990
Trisha Yearwood - She's in Love with the Boy | 1991
Travis Tritt - T-R-O-U-B-L-E | 1992
John Michael Montgomery - I Swear | 1993
Toby Keith - Should've Been a Cowboy | 1993
Dixie Chicks - Wide Open Spaces | 1998
Dixie Chicks - Goodbye Earl | 1999
LeAnn Rimes - How Do I Live | 1997
LeAnn Rimes - Blue | 1996
Martina McBride - Independence Day | 1994
Mary Chapin Carpenter - Passionate Kisses | 1992
Clint Black - A Good Run of Bad Luck | 1993
Vince Gill - I Still Believe in You | 1992
Deana Carter - Strawberry Wine | 1996
Jo Dee Messina - Heads Carolina, Tails California | 1996
Diamond Rio - Meet in the Middle | 1991
Joe Diffie - Pickup Man | 1994
Lonestar - Amazed | 1999
Kenny Chesney - She Thinks My Tractor's Sexy | 1999
Toby Keith - I Love This Bar | 2003
Carrie Underwood - Before He Cheats | 2006
Carrie Underwood - Jesus, Take the Wheel | 2005
Big & Rich - Save a Horse (Ride a Cowboy) | 2004
Gretchen Wilson - Redneck Woman | 2004
Rascal Flatts - Life Is a Highway | 2006
Rascal Flatts - Bless the Broken Road | 2004
Keith Urban - Somebody Like You | 2002
Kenny Chesney - No Shoes, No Shirt, No Problems | 2002
Alan Jackson & Jimmy Buffett - It's Five O'Clock Somewhere | 2003
Tim McGraw - Live Like You Were Dying | 2004
Taylor Swift - Love Story | 2008
Taylor Swift - Our Song | 2006
Lady Antebellum - Need You Now | 2009
Zac Brown Band - Chicken Fried | 2008
The Band Perry - If I Die Young | 2010
Miranda Lambert - The House That Built Me | 2010
Jason Aldean - Dirt Road Anthem | 2011
Luke Bryan - Country Girl (Shake It for Me) | 2011
Florida Georgia Line - Cruise | 2012
Chris Stapleton - Tennessee Whiskey | 2015
Thomas Rhett - Die a Happy Man | 2015
Luke Bryan - Kick the Dust Up | 2015
Luke Combs - Hurricane | 2016
Maren Morris - My Church | 2016
Florida Georgia Line - H.O.L.Y. | 2016
Lee Brice - Rumor | 2016
Carrie Underwood - Church Bells | 2016
Luke Combs - When It Rains It Pours | 2017
Kane Brown - Heaven | 2017
Kane Brown - What Ifs | 2017
Thomas Rhett - Marry Me | 2017
Sam Hunt - Body Like a Back Road | 2017
Luke Combs - Beautiful Crazy | 2018
Morgan Wallen - Whiskey Glasses | 2018
Kacey Musgraves - Space Cowboy | 2018
Dan + Shay - Tequila | 2018
Dan + Shay - Speechless | 2018
Jason Aldean - You Make It Easy | 2018
Maren Morris - The Bones | 2019
Gabby Barrett - I Hope | 2019
Old Dominion - One Man Band | 2019
Blake Shelton - God's Country | 2019
Chris Stapleton - Starting Over | 2020
Morgan Wallen - Wasted on You | 2021
Jordan Davis - Buy Dirt | 2021
Cody Johnson - 'Til You Can't | 2021
Walker Hayes - Fancy Like | 2021
Zach Bryan - Something in the Orange | 2022
Lainey Wilson - Heart Like a Truck | 2022
Bailey Zimmerman - Rock and a Hard Place | 2022
Morgan Wallen - Last Night | 2023
Luke Combs - Fast Car | 2023
Jelly Roll - Need a Favor | 2023
Shaboozey - A Bar Song (Tipsy) | 2024
Post Malone & Morgan Wallen - I Had Some Help | 2024
`,
  rock: `
The Rolling Stones - (I Can't Get No) Satisfaction | 1965
The Rolling Stones - Paint It Black | 1966
The Beatles - Come Together | 1969
The Beatles - Hey Jude | 1968
The Who - My Generation | 1965
The Who - Baba O'Riley | 1971
Led Zeppelin - Whole Lotta Love | 1969
Led Zeppelin - Immigrant Song | 1970
Led Zeppelin - Stairway to Heaven | 1971
Jimi Hendrix - Purple Haze | 1967
The Doors - Light My Fire | 1967
Creedence Clearwater Revival - Fortunate Son | 1969
Creedence Clearwater Revival - Bad Moon Rising | 1969
Steppenwolf - Born to Be Wild | 1968
Black Sabbath - Paranoid | 1970
Deep Purple - Smoke on the Water | 1972
Pink Floyd - Money | 1973
Pink Floyd - Another Brick in the Wall, Pt. 2 | 1979
Lynyrd Skynyrd - Free Bird | 1973
Lynyrd Skynyrd - Sweet Home Alabama | 1974
Steve Miller Band - The Joker | 1973
Aerosmith - Dream On | 1973
Aerosmith - Walk This Way | 1975
Queen - Bohemian Rhapsody | 1975
Queen - We Will Rock You | 1977
Bruce Springsteen - Born to Run | 1975
Kiss - Rock and Roll All Nite | 1975
Bad Company - Feel Like Makin' Love | 1975
Eagles - Hotel California | 1976
Boston - More Than a Feeling | 1976
Kansas - Carry On Wayward Son | 1976
Thin Lizzy - The Boys Are Back in Town | 1976
Blue Öyster Cult - (Don't Fear) The Reaper | 1976
Tom Petty and the Heartbreakers - American Girl | 1976
Fleetwood Mac - Go Your Own Way | 1977
Fleetwood Mac - Dreams | 1977
Foreigner - Cold as Ice | 1977
Heart - Barracuda | 1977
Electric Light Orchestra - Mr. Blue Sky | 1977
The Cars - Just What I Needed | 1978
Van Halen - Runnin' with the Devil | 1978
Cheap Trick - I Want You to Want Me | 1979
AC/DC - Highway to Hell | 1979
AC/DC - Back in Black | 1980
AC/DC - You Shook Me All Night Long | 1980
Queen - Another One Bites the Dust | 1980
Pat Benatar - Hit Me with Your Best Shot | 1980
REO Speedwagon - Keep On Loving You | 1980
Journey - Don't Stop Believin' | 1981
Joan Jett & the Blackhearts - I Love Rock 'n' Roll | 1981
Foreigner - Juke Box Hero | 1981
Loverboy - Working for the Weekend | 1981
Survivor - Eye of the Tiger | 1982
John Mellencamp - Jack & Diane | 1982
Billy Idol - White Wedding | 1982
Journey - Separate Ways (Worlds Apart) | 1983
Def Leppard - Photograph | 1983
Pat Benatar - Love Is a Battlefield | 1983
Billy Idol - Rebel Yell | 1983
The Police - Every Breath You Take | 1983
Quiet Riot - Cum On Feel the Noize | 1983
Van Halen - Jump | 1984
Van Halen - Panama | 1984
Bruce Springsteen - Born in the U.S.A. | 1984
Bruce Springsteen - Dancing in the Dark | 1984
Bryan Adams - Summer of '69 | 1984
Scorpions - Rock You Like a Hurricane | 1984
Twisted Sister - We're Not Gonna Take It | 1984
Huey Lewis and the News - The Power of Love | 1985
Dire Straits - Walk of Life | 1985
Bon Jovi - Livin' on a Prayer | 1986
Bon Jovi - You Give Love a Bad Name | 1986
Bon Jovi - Wanted Dead or Alive | 1986
Europe - The Final Countdown | 1986
Def Leppard - Pour Some Sugar on Me | 1987
Guns N' Roses - Sweet Child o' Mine | 1987
Guns N' Roses - Welcome to the Jungle | 1987
Guns N' Roses - Paradise City | 1987
Whitesnake - Here I Go Again | 1987
Heart - Alone | 1987
U2 - With or Without You | 1987
U2 - Where the Streets Have No Name | 1987
Mötley Crüe - Kickstart My Heart | 1989
Tom Petty - Free Fallin' | 1989
`,
  hairmetal: `
Mötley Crüe - Girls, Girls, Girls
Mötley Crüe - Dr. Feelgood
Mötley Crüe - Home Sweet Home
Mötley Crüe - Kickstart My Heart
Poison - Every Rose Has Its Thorn
Poison - Talk Dirty to Me
Poison - Nothin' but a Good Time
Def Leppard - Pour Some Sugar on Me
Def Leppard - Rock of Ages
Def Leppard - Hysteria
Bon Jovi - Livin' on a Prayer
Bon Jovi - Bad Medicine
Bon Jovi - Runaway
Whitesnake - Here I Go Again
Whitesnake - Is This Love
Skid Row - 18 and Life
Skid Row - I Remember You
Warrant - Cherry Pie
Warrant - Heaven
Ratt - Round and Round
Cinderella - Don't Know What You Got (Till It's Gone)
Cinderella - Nobody's Fool
Twisted Sister - We're Not Gonna Take It
Twisted Sister - I Wanna Rock
Quiet Riot - Cum On Feel the Noize
Europe - The Final Countdown
Europe - Carrie
Extreme - More Than Words
Mr. Big - To Be with You
Winger - Seventeen
Great White - Once Bitten, Twice Shy
Firehouse - Love of a Lifetime
Slaughter - Up All Night
Scorpions - Rock You Like a Hurricane
Scorpions - Wind of Change
Guns N' Roses - Sweet Child o' Mine
Kiss - Crazy Crazy Nights
Dokken - Breaking the Chains
Night Ranger - Sister Christian
Van Halen - Hot for Teacher
`,
  altrock: `
Nirvana - Smells Like Teen Spirit
Pearl Jam - Alive
Pearl Jam - Even Flow
Soundgarden - Black Hole Sun
Red Hot Chili Peppers - Under the Bridge
Red Hot Chili Peppers - Scar Tissue
R.E.M. - Losing My Religion
R.E.M. - Man on the Moon
The Cranberries - Zombie
The Cranberries - Linger
Radiohead - Creep | E
Green Day - Basket Case
Green Day - Good Riddance (Time of Your Life)
Weezer - Buddy Holly
Weezer - Say It Ain't So
Oasis - Wonderwall
Oasis - Don't Look Back in Anger
Blur - Song 2
The Smashing Pumpkins - 1979
The Smashing Pumpkins - Bullet with Butterfly Wings
Foo Fighters - Everlong
Foo Fighters - My Hero
Stone Temple Pilots - Plush
Alice in Chains - Man in the Box
Beck - Loser
No Doubt - Just a Girl
No Doubt - Don't Speak
Third Eye Blind - Semi-Charmed Life
Matchbox Twenty - 3AM
Counting Crows - Mr. Jones
Live - Lightning Crashes
Bush - Glycerine
Collective Soul - Shine
Alanis Morissette - You Oughta Know | E
Alanis Morissette - Ironic
Sublime - What I Got | E
Everclear - Santa Monica
Semisonic - Closing Time
The Verve - Bitter Sweet Symphony
Goo Goo Dolls - Iris
Gin Blossoms - Hey Jealousy
Hootie & the Blowfish - Only Wanna Be with You
Spin Doctors - Two Princes
4 Non Blondes - What's Up?
`,
  grunge: `
Nirvana - Smells Like Teen Spirit
Nirvana - Come as You Are
Nirvana - Lithium
Nirvana - Heart-Shaped Box
Nirvana - In Bloom
Nirvana - All Apologies
Pearl Jam - Alive
Pearl Jam - Jeremy
Pearl Jam - Even Flow
Pearl Jam - Black
Pearl Jam - Better Man
Soundgarden - Black Hole Sun
Soundgarden - Spoonman
Soundgarden - Fell on Black Days
Soundgarden - Outshined
Alice in Chains - Man in the Box
Alice in Chains - Would?
Alice in Chains - Rooster
Alice in Chains - No Excuses
Stone Temple Pilots - Plush
Stone Temple Pilots - Interstate Love Song
Stone Temple Pilots - Vasoline
Stone Temple Pilots - Creep
Temple of the Dog - Hunger Strike
Mudhoney - Touch Me I'm Sick
Screaming Trees - Nearly Lost You
Mad Season - River of Deceit
Bush - Glycerine
Bush - Machinehead
Bush - Comedown
Silverchair - Tomorrow
Candlebox - Far Behind
Hole - Celebrity Skin | E
Hole - Malibu
Foo Fighters - This Is a Call
Live - I Alone
Collective Soul - Shine
Seven Mary Three - Cumbersome
`,
  punk: `
Blink-182 - All the Small Things
Blink-182 - What's My Age Again?
Blink-182 - I Miss You
Blink-182 - Dammit | E
Green Day - Basket Case
Green Day - American Idiot | E
Green Day - Boulevard of Broken Dreams
Sum 41 - Fat Lip | E
Sum 41 - In Too Deep
Good Charlotte - The Anthem
Good Charlotte - Lifestyles of the Rich & Famous
Simple Plan - Welcome to My Life
Simple Plan - I'm Just a Kid
New Found Glory - My Friends Over You
Jimmy Eat World - The Middle
Jimmy Eat World - Sweetness
Fall Out Boy - Sugar, We're Goin Down
Fall Out Boy - Dance, Dance
Fall Out Boy - Thnks fr th Mmrs
Panic! at the Disco - I Write Sins Not Tragedies | E
My Chemical Romance - Welcome to the Black Parade
My Chemical Romance - Helena
My Chemical Romance - I'm Not Okay (I Promise)
Paramore - Misery Business
Paramore - Ain't It Fun
Paramore - That's What You Get
All Time Low - Dear Maria, Count Me In
The All-American Rejects - Dirty Little Secret
The All-American Rejects - Gives You Hell
The All-American Rejects - Swing, Swing
Yellowcard - Ocean Avenue
Taking Back Sunday - MakeDamnSure | E
Dashboard Confessional - Hands Down
The Used - The Taste of Ink
Avril Lavigne - Sk8er Boi
Avril Lavigne - Complicated
Hawthorne Heights - Ohio Is for Lovers
Boys Like Girls - The Great Escape
Mayday Parade - Jamie All Over
`,
  indie: `
Arctic Monkeys - Do I Wanna Know?
Arctic Monkeys - I Bet You Look Good on the Dancefloor
Arctic Monkeys - 505
The Strokes - Last Nite
The Strokes - Reptilia
The Killers - Mr. Brightside
The Killers - Somebody Told Me
Franz Ferdinand - Take Me Out
The White Stripes - Seven Nation Army
Yeah Yeah Yeahs - Maps
Vampire Weekend - A-Punk
Vampire Weekend - Oxford Comma | E
MGMT - Electric Feel
MGMT - Kids
MGMT - Time to Pretend
Foster the People - Pumped Up Kicks
Phoenix - 1901
Phoenix - Lisztomania
Two Door Cinema Club - What You Know
Passion Pit - Sleepyhead
Florence + the Machine - Dog Days Are Over
Of Monsters and Men - Little Talks
Mumford & Sons - Little Lion Man | E
The Lumineers - Ho Hey
Modest Mouse - Float On
The Shins - New Slang
Death Cab for Cutie - I Will Follow You into the Dark
Arcade Fire - Wake Up
Bloc Party - Banquet
The Black Keys - Lonely Boy
Cage the Elephant - Ain't No Rest for the Wicked
Glass Animals - Heat Waves
Tame Impala - The Less I Know the Better
alt-J - Breezeblocks
Hozier - Take Me to Church
Lorde - Royals
Peter Bjorn and John - Young Folks
Grouplove - Tongue Tied
Young the Giant - My Body
Portugal. The Man - Feel It Still
The Neighbourhood - Sweater Weather
Bon Iver - Skinny Love
`,
  pop: `
Taylor Swift - Shake It Off
Taylor Swift - Blank Space
Taylor Swift - Anti-Hero
Ed Sheeran - Shape of You
Ed Sheeran - Perfect
Mark Ronson ft. Bruno Mars - Uptown Funk
Bruno Mars - Just the Way You Are
Bruno Mars - 24K Magic
Katy Perry - Firework
Katy Perry - Roar
Lady Gaga - Bad Romance
Lady Gaga - Poker Face
Rihanna - Umbrella
Rihanna - We Found Love
Beyoncé - Halo
Adele - Rolling in the Deep
Adele - Hello
Justin Timberlake - Can't Stop the Feeling!
Pharrell Williams - Happy
Harry Styles - As It Was
Harry Styles - Watermelon Sugar
Dua Lipa - Levitating
Dua Lipa - Don't Start Now
The Weeknd - Blinding Lights
Olivia Rodrigo - drivers license
Olivia Rodrigo - good 4 u | E
Billie Eilish - bad guy
Ariana Grande - 7 rings | E
Ariana Grande - Into You
Miley Cyrus - Flowers
Miley Cyrus - Party in the U.S.A.
Kelly Clarkson - Since U Been Gone
Britney Spears - ...Baby One More Time
Britney Spears - Toxic
Justin Bieber - Sorry
Shawn Mendes - Stitches
Sia - Cheap Thrills
Maroon 5 - Moves like Jagger
Sabrina Carpenter - Espresso
Carly Rae Jepsen - Call Me Maybe
`,
  dancepop: `
Lady Gaga - Just Dance
Lady Gaga - Poker Face
Kylie Minogue - Can't Get You Out of My Head
Kylie Minogue - Padam Padam
Madonna - Hung Up
Madonna - Vogue
Britney Spears - Toxic
Britney Spears - Womanizer
Rihanna - Don't Stop the Music
Rihanna - Only Girl (In the World)
Rihanna - We Found Love
Dua Lipa - Physical
Dua Lipa - Levitating
Dua Lipa - Dance the Night
Calvin Harris - Feel So Close
Calvin Harris & Dua Lipa - One Kiss
Katy Perry - Last Friday Night (T.G.I.F.)
Katy Perry - California Gurls
Kesha - TiK ToK
Kesha - Blow
Jennifer Lopez - On the Floor
Pitbull - Give Me Everything
Black Eyed Peas - I Gotta Feeling
Black Eyed Peas - Boom Boom Pow
LMFAO - Party Rock Anthem
Flo Rida - Good Feeling
Taio Cruz - Dynamite
Usher - DJ Got Us Fallin' in Love
Ellie Goulding - Burn
Robyn - Dancing on My Own
Robyn - Call Your Girlfriend
Cascada - Everytime We Touch
Beyoncé - Crazy in Love
Beyoncé - Single Ladies (Put a Ring on It)
Lady Gaga & Ariana Grande - Rain on Me
The Weeknd - Blinding Lights
Doja Cat - Say So
Sabrina Carpenter - Espresso
`,
  hiphop: `
The Sugarhill Gang - Rapper's Delight | 1979
Grandmaster Flash and the Furious Five - The Message | 1982
Run-DMC - It's Tricky | 1986
Run-DMC - Walk This Way | 1986
Beastie Boys - (You Gotta) Fight for Your Right (To Party!) | 1986
Salt-N-Pepa - Push It | 1987
Eric B. & Rakim - Paid in Full | 1987
DJ Jazzy Jeff & The Fresh Prince - Parents Just Don't Understand | 1988
N.W.A - Straight Outta Compton | 1988 | E
Young MC - Bust a Move | 1989
Tone Loc - Funky Cold Medina | 1989
Public Enemy - Fight the Power | 1989
De La Soul - Me Myself and I | 1989
MC Hammer - U Can't Touch This | 1990
Vanilla Ice - Ice Ice Baby | 1990
A Tribe Called Quest - Can I Kick It? | 1990
LL Cool J - Mama Said Knock You Out | 1990
Digital Underground - The Humpty Dance | 1990
DJ Jazzy Jeff & The Fresh Prince - Summertime | 1991
Naughty by Nature - O.P.P. | 1991
P.M. Dawn - Set Adrift on Memory Bliss | 1991
Marky Mark and the Funky Bunch - Good Vibrations | 1991
Kris Kross - Jump | 1992
House of Pain - Jump Around | 1992
Sir Mix-a-Lot - Baby Got Back | 1992 | E
Arrested Development - Tennessee | 1992
Arrested Development - Mr. Wendal | 1992
Pete Rock & CL Smooth - They Reminisce Over You (T.R.O.Y.) | 1992
Dr. Dre - Nuthin' but a "G" Thang | 1992 | E
Tag Team - Whoomp! (There It Is) | 1993
Naughty by Nature - Hip Hop Hooray | 1993
Salt-N-Pepa - Shoop | 1993
Salt-N-Pepa - Whatta Man | 1993
Digable Planets - Rebirth of Slick (Cool Like Dat) | 1993
Cypress Hill - Insane in the Brain | 1993 | E
Wu-Tang Clan - C.R.E.A.M. | 1993 | E
Beastie Boys - Sabotage | 1994
Snoop Doggy Dogg - Gin and Juice | 1994 | E
The Notorious B.I.G. - Juicy | 1994 | E
Warren G - Regulate | 1994 | E
69 Boyz - Tootsee Roll | 1994
Coolio - Fantastic Voyage | 1994
Ini Kamoze - Here Comes the Hotstepper | 1994
Coolio - Gangsta's Paradise | 1995
Skee-Lo - I Wish | 1995
LL Cool J - Hey Lover | 1995
2Pac - California Love | 1995 | E
Bone Thugs-N-Harmony - Tha Crossroads | 1996
Fugees - Ready or Not | 1996
Puff Daddy - I'll Be Missing You | 1997
Mase - Feel So Good | 1997
Will Smith - Men in Black | 1997
The Notorious B.I.G. - Hypnotize | 1997 | E
Will Smith - Gettin' Jiggy wit It | 1998
Will Smith - Miami | 1998
Beastie Boys - Intergalactic | 1998
Pras - Ghetto Supastar (That Is What You Are) | 1998
Lauryn Hill - Doo Wop (That Thing) | 1998
Jay-Z - Hard Knock Life (Ghetto Anthem) | 1998 | E
Juvenile - Back That Azz Up | 1998 | E
Eminem - My Name Is | 1999 | E
Dr. Dre - Still D.R.E. | 1999 | E
DMX - Party Up (Up in Here) | 1999 | E
OutKast - Ms. Jackson | 2000 | E
Missy Elliott - Get Ur Freak On | 2001 | E
Eminem - Without Me | 2002 | E
Eminem - Lose Yourself | 2002 | E
Nelly - Hot in Herre | 2002
Missy Elliott - Work It | 2002 | E
OutKast - Hey Ya! | 2003
50 Cent - In da Club | 2003 | E
Ludacris - Stand Up | 2003 | E
Kanye West - Gold Digger | 2005 | E
Chamillionaire - Ridin' | 2006 | E
Kanye West - Stronger | 2007
Lil Wayne - Lollipop | 2008 | E
T.I. - Whatever You Like | 2008 | E
Jay-Z - Empire State of Mind | 2009 | E
Macklemore & Ryan Lewis - Can't Hold Us | 2011
Macklemore & Ryan Lewis - Thrift Shop | 2012 | E
Drake - Hotline Bling | 2015
Kendrick Lamar - HUMBLE. | 2017 | E
Cardi B - Bodak Yellow | 2017 | E
Post Malone - rockstar | 2017 | E
Drake - God's Plan | 2018 | E
Travis Scott - SICKO MODE | 2018 | E
Lil Nas X - Old Town Road | 2019
Jack Harlow - First Class | 2022 | E
Kendrick Lamar - Not Like Us | 2024 | E
`,
  rnb: `
Luther Vandross - Never Too Much | 1981
Marvin Gaye - Sexual Healing | 1982
Janet Jackson - Nasty | 1986
Whitney Houston - I Wanna Dance with Somebody (Who Loves Me) | 1987
Bobby Brown - My Prerogative | 1988
New Edition - If It Isn't Love | 1988
En Vogue - Hold On | 1990
Bell Biv DeVoe - Poison | 1990
Tony! Toni! Toné! - Feels Good | 1990
Boyz II Men - Motownphilly | 1991
Color Me Badd - I Wanna Sex You Up | 1991
Boyz II Men - End of the Road | 1992
Whitney Houston - I Will Always Love You | 1992
En Vogue - My Lovin' (You're Never Gonna Get It) | 1992
Jodeci - Come and Talk to Me | 1992
Shai - If I Ever Fall in Love | 1992
Mary J. Blige - Real Love | 1992
SWV - Right Here (Human Nature Remix) | 1993
SWV - Weak | 1993
Zhané - Hey Mr. DJ | 1993
Janet Jackson - That's the Way Love Goes | 1993
Boyz II Men - I'll Make Love to You | 1994
TLC - Creep | 1994
TLC - Waterfalls | 1995
Mariah Carey - Fantasy | 1995
Monica - Don't Take It Personal (Just One of Dem Days) | 1995
Montell Jordan - This Is How We Do It | 1995
D'Angelo - Brown Sugar | 1995
Mariah Carey - Always Be My Baby | 1996
Toni Braxton - Un-Break My Heart | 1996
Blackstreet - No Diggity | 1996
Mark Morrison - Return of the Mack | 1996
Ginuwine - Pony | 1996
Dru Hill - In My Bed | 1996
Keith Sweat - Twisted | 1996
Joe - All the Things (Your Man Won't Do) | 1996
Usher - You Make Me Wanna... | 1997
K-Ci & JoJo - All My Life | 1997
Janet Jackson - Together Again | 1997
Erykah Badu - On & On | 1997
Next - Too Close | 1997
Brandy & Monica - The Boy Is Mine | 1998
Aaliyah - Are You That Somebody? | 1998
Lauryn Hill - Ex-Factor | 1998
TLC - No Scrubs | 1999
Destiny's Child - Bills, Bills, Bills | 1999
Destiny's Child - Say My Name | 1999
Brian McKnight - Back at One | 1999
Aaliyah - Try Again | 2000
Alicia Keys - Fallin' | 2001
Mary J. Blige - Family Affair | 2001
Beyoncé - Crazy in Love | 2003
Usher - Yeah! | 2004
Usher - Burn | 2004
Mario - Let Me Love You | 2004
Ciara - 1, 2 Step | 2004
Ne-Yo - So Sick | 2006
Alicia Keys - No One | 2007
Ne-Yo - Miss Independent | 2008
Frank Ocean - Thinkin Bout You | 2012
John Legend - All of Me | 2013
The Weeknd - Earned It | 2015
H.E.R. - Focus | 2016
Bruno Mars - That's What I Like | 2016
Daniel Caesar - Best Part | 2017
Silk Sonic - Leave the Door Open | 2021
SZA - Kill Bill | 2022 | E
SZA - Snooze | 2022 | E
`,
  soul: `
Aretha Franklin - Respect
Aretha Franklin - (You Make Me Feel Like) A Natural Woman
Aretha Franklin - Think
Otis Redding - (Sittin' On) The Dock of the Bay
Otis Redding - Try a Little Tenderness
Sam Cooke - A Change Is Gonna Come
Sam Cooke - Twistin' the Night Away
Sam Cooke - Bring It On Home to Me
Ray Charles - What'd I Say
Ray Charles - Hit the Road Jack
Ray Charles - Georgia on My Mind
James Brown - I Got You (I Feel Good)
James Brown - Papa's Got a Brand New Bag
Wilson Pickett - In the Midnight Hour
Wilson Pickett - Mustang Sally
Sam & Dave - Soul Man
Sam & Dave - Hold On, I'm Comin'
Ben E. King - Stand by Me
Al Green - Let's Stay Together
Al Green - Tired of Being Alone
Bill Withers - Lean on Me
Bill Withers - Ain't No Sunshine
Bill Withers - Lovely Day
Etta James - At Last
Etta James - I'd Rather Go Blind
Marvin Gaye - What's Going On
Marvin Gaye - Let's Get It On
Curtis Mayfield - Move On Up
Percy Sledge - When a Man Loves a Woman
The Isley Brothers - Shout
Booker T. & the M.G.'s - Green Onions
Gladys Knight & the Pips - Midnight Train to Georgia
Roberta Flack - Killing Me Softly with His Song
Isaac Hayes - Theme from Shaft
The O'Jays - Love Train
Jackie Wilson - (Your Love Keeps Lifting Me) Higher and Higher
Amy Winehouse - Rehab
Amy Winehouse - Valerie
Leon Bridges - Coming Home
`,
  motown: `
The Supremes - Where Did Our Love Go
The Supremes - Baby Love
The Supremes - Stop! In the Name of Love
The Supremes - You Can't Hurry Love
The Temptations - My Girl
The Temptations - Ain't Too Proud to Beg
The Temptations - Papa Was a Rollin' Stone
Marvin Gaye - I Heard It Through the Grapevine
Marvin Gaye & Tammi Terrell - Ain't No Mountain High Enough
Stevie Wonder - Superstition
Stevie Wonder - Signed, Sealed, Delivered I'm Yours
Stevie Wonder - Sir Duke
Stevie Wonder - Isn't She Lovely
The Jackson 5 - I Want You Back
The Jackson 5 - ABC
The Jackson 5 - I'll Be There
Smokey Robinson & the Miracles - The Tracks of My Tears
Smokey Robinson & the Miracles - The Tears of a Clown
The Miracles - Shop Around
Martha and the Vandellas - Dancing in the Street
Martha and the Vandellas - Heat Wave
Four Tops - I Can't Help Myself (Sugar Pie Honey Bunch)
Four Tops - Reach Out I'll Be There
The Marvelettes - Please Mr. Postman
Mary Wells - My Guy
Edwin Starr - War
Lionel Richie - All Night Long (All Night)
Commodores - Easy
Commodores - Brick House
Diana Ross - Ain't No Mountain High Enough
Diana Ross - I'm Coming Out
Rick James - Super Freak
Gladys Knight & the Pips - I Heard It Through the Grapevine
Jr. Walker & the All Stars - Shotgun
The Contours - Do You Love Me
Boyz II Men - Motownphilly
`,
  funk: `
James Brown - Get Up (I Feel Like Being a) Sex Machine
James Brown - Super Bad
Parliament - Give Up the Funk (Tear the Roof off the Sucker)
Parliament - Flash Light
Funkadelic - One Nation Under a Groove
Sly & the Family Stone - Thank You (Falettinme Be Mice Elf Agin)
Sly & the Family Stone - Everyday People
Sly & the Family Stone - Dance to the Music
Kool & the Gang - Jungle Boogie
Kool & the Gang - Celebration
Kool & the Gang - Get Down On It
Earth, Wind & Fire - September
Earth, Wind & Fire - Let's Groove
Earth, Wind & Fire - Boogie Wonderland
Rick James - Super Freak
Rick James - Give It to Me Baby
Chic - Le Freak
Chic - Good Times
The Gap Band - You Dropped a Bomb on Me
The Gap Band - Outstanding
Zapp - More Bounce to the Ounce
Cameo - Word Up!
Ohio Players - Love Rollercoaster
Ohio Players - Fire
Wild Cherry - Play That Funky Music
War - Low Rider
War - Why Can't We Be Friends?
Commodores - Brick House
Stevie Wonder - Superstition
Average White Band - Pick Up the Pieces
Tower of Power - What Is Hip?
The Meters - Cissy Strut
Rufus & Chaka Khan - Tell Me Something Good
Prince - Kiss
Prince - 1999
Mark Ronson ft. Bruno Mars - Uptown Funk
Jamiroquai - Virtual Insanity
Jamiroquai - Canned Heat
Vulfpeck - Dean Town
`,
  disco: `
Bee Gees - Stayin' Alive
Bee Gees - Night Fever
Bee Gees - You Should Be Dancing
Donna Summer - I Feel Love
Donna Summer - Hot Stuff
Donna Summer - Last Dance
Gloria Gaynor - I Will Survive
Chic - Le Freak
Chic - Good Times
Sister Sledge - We Are Family
Sister Sledge - He's the Greatest Dancer
Village People - Y.M.C.A.
Village People - Macho Man
KC and the Sunshine Band - Get Down Tonight
KC and the Sunshine Band - That's the Way (I Like It)
KC and the Sunshine Band - (Shake, Shake, Shake) Shake Your Booty
ABBA - Dancing Queen
ABBA - Gimme! Gimme! Gimme! (A Man After Midnight)
ABBA - Voulez-Vous
Earth, Wind & Fire - September
Earth, Wind & Fire - Boogie Wonderland
The Jacksons - Shake Your Body (Down to the Ground)
Michael Jackson - Don't Stop 'Til You Get Enough
Diana Ross - Upside Down
Diana Ross - I'm Coming Out
Anita Ward - Ring My Bell
Thelma Houston - Don't Leave Me This Way
Kool & the Gang - Celebration
Lipps Inc. - Funkytown
Van McCoy - The Hustle
Carl Douglas - Kung Fu Fighting
The Trammps - Disco Inferno
A Taste of Honey - Boogie Oogie Oogie
Yvonne Elliman - If I Can't Have You
Cheryl Lynn - Got to Be Real
Rose Royce - Car Wash
Boney M. - Rasputin
Boney M. - Daddy Cool
Hot Chocolate - You Sexy Thing
Alicia Bridges - I Love the Nightlife
McFadden & Whitehead - Ain't No Stoppin' Us Now
`,
  newwave: `
Duran Duran - Hungry Like the Wolf
Duran Duran - Rio
Duran Duran - Girls on Film
a-ha - Take On Me
Tears for Fears - Everybody Wants to Rule the World
Tears for Fears - Shout
Tears for Fears - Mad World
Talking Heads - Once in a Lifetime
Talking Heads - Psycho Killer
Talking Heads - Burning Down the House
Blondie - Heart of Glass
Blondie - Call Me
Blondie - Atomic
The Cars - Just What I Needed
The Cars - Drive
Devo - Whip It
The B-52's - Love Shack
The B-52's - Rock Lobster
The Police - Roxanne
The Police - Don't Stand So Close to Me
Elvis Costello - Pump It Up
The Cure - Just Like Heaven
The Cure - Boys Don't Cry
Simple Minds - Don't You (Forget About Me)
The Pretenders - Brass in Pocket
Echo & the Bunnymen - The Killing Moon
The Psychedelic Furs - Pretty in Pink
Thompson Twins - Hold Me Now
Men Without Hats - The Safety Dance
Dexys Midnight Runners - Come On Eileen
INXS - Need You Tonight
A Flock of Seagulls - I Ran (So Far Away)
Modern English - I Melt with You
Adam Ant - Goody Two Shoes
Missing Persons - Walking in L.A.
The Go-Go's - We Got the Beat
The Go-Go's - Our Lips Are Sealed
Squeeze - Tempted
Spandau Ballet - True
Billy Idol - Dancing with Myself
`,
  synthpop: `
Depeche Mode - Just Can't Get Enough
Depeche Mode - Enjoy the Silence
Depeche Mode - Personal Jesus
New Order - Blue Monday
New Order - Bizarre Love Triangle
Pet Shop Boys - West End Girls
Pet Shop Boys - It's a Sin
Eurythmics - Sweet Dreams (Are Made of This)
Soft Cell - Tainted Love
The Human League - Don't You Want Me
Yazoo - Only You
Yazoo - Don't Go
Erasure - A Little Respect
Orchestral Manoeuvres in the Dark - If You Leave
Orchestral Manoeuvres in the Dark - Enola Gay
Gary Numan - Cars
Tears for Fears - Everybody Wants to Rule the World
a-ha - Take On Me
Alphaville - Forever Young
Alphaville - Big in Japan
Ultravox - Vienna
Visage - Fade to Grey
Howard Jones - Things Can Only Get Better
Nik Kershaw - Wouldn't It Be Good
Bronski Beat - Smalltown Boy
Kraftwerk - The Model
Naked Eyes - Always Something There to Remind Me
Berlin - Take My Breath Away
Animotion - Obsession
Real Life - Send Me an Angel
The Weeknd - Blinding Lights
CHVRCHES - The Mother We Share
Robyn - Dancing on My Own
M83 - Midnight City
The Killers - Somebody Told Me
Owl City - Fireflies
La Roux - Bulletproof
`,
  edm: `
Avicii - Levels
Avicii - Wake Me Up
Avicii - The Nights
Swedish House Mafia - Don't You Worry Child
Swedish House Mafia - Save the World
Calvin Harris - Summer
Calvin Harris - This Is What You Came For
Calvin Harris - Feel So Close
David Guetta - Titanium
David Guetta - When Love Takes Over
Zedd - Clarity
Zedd - The Middle
Martin Garrix - Animals
Martin Garrix - Scared to Be Lonely
The Chainsmokers - Closer
The Chainsmokers - Don't Let Me Down
The Chainsmokers & Coldplay - Something Just Like This
Jack Ü - Where Are Ü Now
Major Lazer - Lean On
Marshmello - Happier
Marshmello - Alone
Kygo - Firestone
Alesso - Heroes (We Could Be)
Afrojack - Take Over Control
Tiësto - The Business
Tiësto - Red Lights
Clean Bandit - Rather Be
Disclosure - Latch
Daft Punk - One More Time
Daft Punk - Get Lucky
Daft Punk - Harder, Better, Faster, Stronger
deadmau5 - Ghosts 'n' Stuff
Flume - Never Be Like You
Porter Robinson - Language
Fred again.. - Marea (We've Lost Dancing)
Eric Prydz - Call on Me
Alan Walker - Faded
Galantis - Runaway (U & I)
DJ Snake & Lil Jon - Turn Down for What
`,
  house: `
Daft Punk - Around the World
Daft Punk - One More Time
Stardust - Music Sounds Better with You
Modjo - Lady (Hear Me Tonight)
Robin S. - Show Me Love
CeCe Peniston - Finally
Crystal Waters - Gypsy Woman (She's Homeless)
Black Box - Ride on Time
Technotronic - Pump Up the Jam
C+C Music Factory - Gonna Make You Sweat (Everybody Dance Now)
Snap! - The Power
Snap! - Rhythm Is a Dancer
Madonna - Vogue
Inner City - Good Life
Frankie Knuckles - Your Love
Mr. Fingers - Can You Feel It
Marshall Jefferson - Move Your Body
Eric Prydz - Call on Me
Benny Benassi - Satisfaction
Bob Sinclar - World, Hold On
Spiller - Groovejet (If This Ain't Love)
Armand Van Helden - You Don't Know Me
Fatboy Slim - Praise You
Fatboy Slim - Right Here, Right Now
Basement Jaxx - Where's Your Head At
Basement Jaxx - Romeo
Disclosure - Latch
Disclosure - White Noise
Duke Dumont - Need U (100%)
Calvin Harris - How Deep Is Your Love
FISHER - Losing It
Purple Disco Machine - Hypnotized
Joel Corry - Head & Heart
Peggy Gou - (It Goes Like) Nanana
Duck Sauce - Barbra Streisand
Shapeshifters - Lola's Theme
Deee-Lite - Groove Is in the Heart
Everything but the Girl - Missing
Felix - Don't You Want Me
Faithless - Insomnia
`,
  reggae: `
Bob Marley & The Wailers - One Love/People Get Ready
Bob Marley & The Wailers - Three Little Birds
Bob Marley & The Wailers - Could You Be Loved
Bob Marley & The Wailers - Is This Love
Bob Marley & The Wailers - No Woman, No Cry
Bob Marley & The Wailers - Buffalo Soldier
Bob Marley & The Wailers - Redemption Song
Bob Marley & The Wailers - Jamming
Bob Marley & The Wailers - Stir It Up
Bob Marley & The Wailers - Get Up, Stand Up
Jimmy Cliff - The Harder They Come
Jimmy Cliff - Many Rivers to Cross
Johnny Nash - I Can See Clearly Now
Toots & the Maytals - Pressure Drop
Toots & the Maytals - 54-46 That's My Number
Desmond Dekker - Israelites
Peter Tosh - Legalize It
UB40 - Red Red Wine
UB40 - (I Can't Help) Falling in Love with You
Shaggy - Boombastic
Shaggy - It Wasn't Me
Shaggy - Angel
Sean Paul - Get Busy
Sean Paul - Temperature
Sean Paul - Gimme the Light
Inner Circle - Bad Boys
Inner Circle - Sweat (A La La La La Long)
Ini Kamoze - Here Comes the Hotstepper
Snow - Informer
Eddy Grant - Electric Avenue
Third World - Now That We've Found Love
Damian Marley - Welcome to Jamrock | E
Burning Spear - Marcus Garvey
Musical Youth - Pass the Dutchie
Chaka Demus & Pliers - Murder She Wrote
Chaka Demus & Pliers - Tease Me
Ziggy Marley - Tomorrow People
Big Mountain - Baby, I Love Your Way
Maxi Priest - Close to You
OMI - Cheerleader
MAGIC! - Rude
Matisyahu - King Without a Crown
`,
  latin: `
Ricky Martin - Livin' la Vida Loca
Ricky Martin - She Bangs
Shakira - Hips Don't Lie
Shakira - Whenever, Wherever
Shakira - Waka Waka (This Time for Africa)
Jennifer Lopez - Let's Get Loud
Jennifer Lopez - On the Floor
Gloria Estefan - Conga
Gloria Estefan - Rhythm Is Gonna Get You
Gloria Estefan - Mi Tierra
Santana - Smooth
Santana - Oye Como Va
Santana - Maria Maria
Los Del Rio - Macarena
Selena - Bidi Bidi Bom Bom
Selena - Como la Flor
Selena - Amor Prohibido
Enrique Iglesias - Bailamos
Enrique Iglesias - Hero
Enrique Iglesias - Bailando
Marc Anthony - Vivir Mi Vida
Marc Anthony - I Need to Know
Luis Fonsi - Despacito
Celia Cruz - La Vida Es un Carnaval
Ritchie Valens - La Bamba
Carlos Vives - La Bicicleta
Juanes - La Camisa Negra
Juan Luis Guerra - Ojalá Que Llueva Café
Prince Royce - Stand by Me
Romeo Santos - Propuesta Indecente
Camila Cabello - Havana
Gipsy Kings - Bamboléo
Gipsy Kings - Volare
Elvis Crespo - Suavemente
Tito Puente - Ran Kan Kan
Pitbull - Time of Our Lives
`,
  reggaeton: `
Daddy Yankee - Gasolina
Daddy Yankee - Con Calma
Daddy Yankee - Dura
Daddy Yankee - Limbo
Luis Fonsi & Daddy Yankee - Despacito
J Balvin - Mi Gente
J Balvin - Ginza
J Balvin - Ay Vamos
Bad Bunny - Tití Me Preguntó | E
Bad Bunny - Dákiti
Bad Bunny - Me Porto Bonito | E
Bad Bunny - Callaita | E
Bad Bunny - MIA | E
DJ Snake - Taki Taki | E
Ozuna - Baila Baila Baila
Nicky Jam - El Amante
Nicky Jam & J Balvin - X
Maluma - Felices los 4 | E
Maluma - Hawái
Karol G & Nicki Minaj - Tusa | E
Karol G - Provenza
Karol G - Bichota | E
Don Omar - Danza Kuduro
Don Omar - Dile
Wisin & Yandel - Rakata
Rauw Alejandro - Todo de Ti
Farruko - Pepas
Anuel AA - China | E
CNCO - Reggaetón Lento
Natti Natasha & Ozuna - Criminal
Becky G - Mayores | E
J Balvin & Bad Bunny - LA CANCIÓN
Sech - Otro Trago | E
Zion & Lennox - Otra Vez
Tego Calderón - Pa' Que Retozen
Ivy Queen - Quiero Bailar
Calle 13 - Atrévete-te-te
Daddy Yankee - Rompe
`,
  kpop: `
BTS - Dynamite
BTS - Butter
BTS - Boy With Luv
BTS - DNA
BTS - Permission to Dance
BLACKPINK - DDU-DU DDU-DU
BLACKPINK - How You Like That
BLACKPINK - Kill This Love
BLACKPINK - Pink Venom
PSY - Gangnam Style
PSY - Gentleman
TWICE - TT
TWICE - Fancy
TWICE - What Is Love?
Red Velvet - Psycho
Red Velvet - Red Flavor
EXO - Growl
EXO - Love Shot
BIGBANG - Bang Bang Bang
BIGBANG - Fantastic Baby
Girls' Generation - Gee
Wonder Girls - Nobody
Stray Kids - God's Menu
Stray Kids - S-Class
SEVENTEEN - Super
NewJeans - Hype Boy
NewJeans - Ditto
NewJeans - Super Shy
IVE - Love Dive
IVE - I AM
(G)I-DLE - Queencard
aespa - Next Level
aespa - Supernova
LE SSERAFIM - ANTIFRAGILE
ITZY - Dalla Dalla
ROSÉ & Bruno Mars - APT.
HUNTR/X - Golden
`,
  yacht: `
Christopher Cross - Sailing
Christopher Cross - Ride Like the Wind
Toto - Rosanna
Toto - Africa
Steely Dan - Peg
Steely Dan - Reelin' in the Years
Steely Dan - Do It Again
Michael McDonald - I Keep Forgettin' (Every Time You're Near)
The Doobie Brothers - What a Fool Believes
The Doobie Brothers - Takin' It to the Streets
Hall & Oates - Rich Girl | E
Hall & Oates - Sara Smile
Hall & Oates - She's Gone
Hall & Oates - I Can't Go for That (No Can Do)
Kenny Loggins - This Is It
Kenny Loggins - I'm Alright
Boz Scaggs - Lowdown
Boz Scaggs - Lido Shuffle
Ambrosia - How Much I Feel
Ambrosia - Biggest Part of Me
Player - Baby Come Back
Rupert Holmes - Escape (The Piña Colada Song)
Robbie Dupree - Steal Away
Ace - How Long
Little River Band - Reminiscing
Little River Band - Lady
Seals and Crofts - Summer Breeze
England Dan & John Ford Coley - I'd Really Love to See You Tonight
Looking Glass - Brandy (You're a Fine Girl)
Gerry Rafferty - Baker Street
Gerry Rafferty - Right Down the Line
Bobby Caldwell - What You Won't Do for Love
Chicago - If You Leave Me Now
Chicago - Hard to Say I'm Sorry
Eagles - New Kid in Town
Al Stewart - Year of the Cat
Pablo Cruise - Love Will Find a Way
George Benson - Give Me the Night
10cc - I'm Not in Love
`,
  folk: `
Simon & Garfunkel - The Sound of Silence
Simon & Garfunkel - Mrs. Robinson
Simon & Garfunkel - Bridge over Troubled Water
Simon & Garfunkel - Cecilia
Bob Dylan - Blowin' in the Wind
Bob Dylan - The Times They Are a-Changin'
Bob Dylan - Like a Rolling Stone
Joni Mitchell - Big Yellow Taxi
Joni Mitchell - Both Sides Now
Cat Stevens - Wild World
Cat Stevens - Father and Son
Cat Stevens - Peace Train
James Taylor - Fire and Rain
James Taylor - Carolina in My Mind
Joan Baez - Diamonds & Rust
Peter, Paul and Mary - Puff, the Magic Dragon
Peter, Paul and Mary - Leaving on a Jet Plane
The Byrds - Turn! Turn! Turn!
The Byrds - Mr. Tambourine Man
Crosby, Stills, Nash & Young - Teach Your Children
Crosby, Stills & Nash - Suite: Judy Blue Eyes
Gordon Lightfoot - If You Could Read My Mind
Gordon Lightfoot - The Wreck of the Edmund Fitzgerald
Don McLean - American Pie
John Denver - Take Me Home, Country Roads
Tracy Chapman - Fast Car
Neil Young - Heart of Gold
Neil Young - Harvest Moon
The Mamas & the Papas - California Dreamin'
Woody Guthrie - This Land Is Your Land
Mumford & Sons - The Cave
The Lumineers - Ho Hey
The Lumineers - Ophelia
Of Monsters and Men - Little Talks
Fleet Foxes - White Winter Hymnal
Bon Iver - Skinny Love
Vance Joy - Riptide
Noah Kahan - Stick Season
The Head and the Heart - Rivers and Roads
Edward Sharpe & the Magnetic Zeros - Home
`,
  blues: `
B.B. King - The Thrill Is Gone
B.B. King - Every Day I Have the Blues
Muddy Waters - Hoochie Coochie Man
Muddy Waters - Mannish Boy
Muddy Waters - Got My Mojo Working
Howlin' Wolf - Smokestack Lightnin'
Howlin' Wolf - Spoonful
John Lee Hooker - Boom Boom
John Lee Hooker - Boogie Chillen'
Robert Johnson - Cross Road Blues
Robert Johnson - Sweet Home Chicago
Etta James - I'd Rather Go Blind
Albert King - Born Under a Bad Sign
Stevie Ray Vaughan - Pride and Joy
Stevie Ray Vaughan - Texas Flood
Cream - Crossroads
Cream - Sunshine of Your Love
The Allman Brothers Band - Statesboro Blues
ZZ Top - La Grange
ZZ Top - Tush
Bonnie Raitt - I Can't Make You Love Me
Bonnie Raitt - Something to Talk About
Gary Moore - Still Got the Blues
The Black Keys - Tighten Up
The Black Keys - Gold on the Ceiling
Gary Clark Jr. - Bright Lights
Big Mama Thornton - Hound Dog
Elmore James - Dust My Broom
Bo Diddley - Bo Diddley
Little Walter - My Babe
Jimmy Reed - Bright Lights, Big City
Buddy Guy - Damn Right, I've Got the Blues | E
Joe Bonamassa - Sloe Gin
Canned Heat - On the Road Again
Big Brother & the Holding Company - Piece of My Heart
Willie Dixon - I Just Want to Make Love to You
`,
  jazz: `
Louis Armstrong - What a Wonderful World
Louis Armstrong - Hello, Dolly!
Ella Fitzgerald & Louis Armstrong - Dream a Little Dream of Me
Ella Fitzgerald & Louis Armstrong - Cheek to Cheek
Ella Fitzgerald & Louis Armstrong - Summertime
Frank Sinatra - Fly Me to the Moon
Frank Sinatra - The Way You Look Tonight
Frank Sinatra - I've Got You Under My Skin
Frank Sinatra - Theme from New York, New York
Dean Martin - That's Amore
Dean Martin - Ain't That a Kick in the Head
Nat King Cole - Unforgettable
Nat King Cole - L-O-V-E
Billie Holiday - God Bless the Child
The Dave Brubeck Quartet - Take Five
Miles Davis - So What
John Coltrane - My Favorite Things
Duke Ellington - Take the 'A' Train
Glenn Miller - In the Mood
Glenn Miller - Moonlight Serenade
Benny Goodman - Sing, Sing, Sing
Cab Calloway - Minnie the Moocher
Louis Prima - Jump, Jive an' Wail
Louis Prima - Just a Gigolo/I Ain't Got Nobody
Bobby Darin - Beyond the Sea
Bobby Darin - Mack the Knife
Tony Bennett - I Left My Heart in San Francisco
Etta James - At Last
Peggy Lee - Fever
Stan Getz & João Gilberto - The Girl from Ipanema
Nina Simone - Feeling Good
Nina Simone - My Baby Just Cares for Me
Michael Bublé - Sway
Norah Jones - Don't Know Why
Harry Connick Jr. - It Had to Be You
Sarah Vaughan - Misty
Chet Baker - My Funny Valentine
Vince Guaraldi Trio - Linus and Lucy
Tony Bennett & Amy Winehouse - Body and Soul
`,
  gospel: `
Kirk Franklin - Stomp
Kirk Franklin - I Smile
Kirk Franklin - Love Theory
Kirk Franklin - Why We Sing
The Edwin Hawkins Singers - Oh Happy Day
Mahalia Jackson - How I Got Over
Mahalia Jackson - Precious Lord, Take My Hand
Aretha Franklin - Amazing Grace
Aretha Franklin - Mary, Don't You Weep
Whitney Houston - I Love the Lord
CeCe Winans - Goodness of God
CeCe Winans - Alabaster Box
BeBe & CeCe Winans - Addictive Love
Yolanda Adams - Open My Heart
Yolanda Adams - Victory
Fred Hammond - No Weapon
Donnie McClurkin - Stand
Marvin Sapp - Never Would Have Made It
Tasha Cobbs Leonard - Break Every Chain
Smokie Norful - I Need You Now
Hezekiah Walker - Every Praise
Israel & New Breed - Moving Forward
Mary Mary - Shackles (Praise You)
Mary Mary - God in Me
Andraé Crouch - Soon and Very Soon
Andraé Crouch - The Blood Will Never Lose Its Power
The Clark Sisters - You Brought the Sunshine
Shirley Caesar - Hold My Mule
Sister Rosetta Tharpe - Up Above My Head
Sister Rosetta Tharpe - This Train
The Staple Singers - I'll Take You There
Jonathan McReynolds - Make Room
Maverick City Music & Elevation Worship - Jireh
Sounds of Blackness - Optimistic
Tye Tribbett - If He Did It Before... Same God
Erica Campbell - A Little More Jesus
Richard Smallwood - Total Praise
James Cleveland - Peace Be Still
`,
  broadway: `
Hamilton - My Shot
Hamilton - The Schuyler Sisters
Hamilton - You'll Be Back
Wicked - Defying Gravity
Wicked - Popular
Wicked - The Wizard and I
Les Misérables - I Dreamed a Dream
Les Misérables - One Day More
Les Misérables - Do You Hear the People Sing?
The Phantom of the Opera - The Phantom of the Opera
The Phantom of the Opera - The Music of the Night
Grease - Summer Nights
Grease - You're the One That I Want
Grease - Greased Lightnin'
Rent - Seasons of Love
Chicago - All That Jazz
Chicago - Cell Block Tango
Cats - Memory
The Sound of Music - My Favorite Things
The Sound of Music - Do-Re-Mi
West Side Story - America
West Side Story - Tonight
Annie - Tomorrow
Annie - It's the Hard-Knock Life
Fiddler on the Roof - If I Were a Rich Man
Fiddler on the Roof - Tradition
The Lion King - Circle of Life
Hairspray - You Can't Stop the Beat
Hairspray - Good Morning Baltimore
Dear Evan Hansen - Waving Through a Window
The Book of Mormon - Hello!
Cabaret - Cabaret
Oklahoma! - Oh, What a Beautiful Mornin'
Jesus Christ Superstar - Superstar
Evita - Don't Cry for Me Argentina
A Chorus Line - One
Six - Ex-Wives
Hadestown - Wait for Me
`,
  metal: `
Metallica - Enter Sandman
Metallica - Master of Puppets
Metallica - Nothing Else Matters
Metallica - One
Iron Maiden - The Trooper
Iron Maiden - Run to the Hills
Iron Maiden - Fear of the Dark
Black Sabbath - Paranoid
Black Sabbath - Iron Man
Black Sabbath - War Pigs
Ozzy Osbourne - Crazy Train
Ozzy Osbourne - Mr. Crowley
Judas Priest - Breaking the Law
Judas Priest - Painkiller
Judas Priest - You've Got Another Thing Comin'
Megadeth - Symphony of Destruction
Megadeth - Holy Wars... The Punishment Due
Slayer - Raining Blood
Pantera - Walk | E
Motörhead - Ace of Spades
Dio - Holy Diver
System of a Down - Chop Suey! | E
System of a Down - Toxicity
Slipknot - Duality | E
Disturbed - Down with the Sickness | E
Disturbed - The Sound of Silence
Avenged Sevenfold - Bat Country
Avenged Sevenfold - Hail to the King
Rammstein - Du Hast
Tool - Schism
Korn - Freak on a Leash | E
Linkin Park - In the End
Rage Against the Machine - Killing in the Name | E
Ghost - Square Hammer
Mastodon - Blood and Thunder
Bring Me the Horizon - Can You Feel My Heart
`,
  ska: `
The Specials - Ghost Town
The Specials - A Message to You, Rudy
The Specials - Too Much Too Young
Madness - One Step Beyond
Madness - Our House
Madness - House of Fun
Madness - Baggy Trousers
The English Beat - Mirror in the Bathroom
The English Beat - Save It for Later
The English Beat - Twist & Crawl
The Selecter - On My Radio
The Selecter - Three Minute Hero
Desmond Dekker - Israelites
The Skatalites - Guns of Navarone
Toots & the Maytals - Monkey Man
Millie Small - My Boy Lollipop
Prince Buster - Al Capone
Bad Manners - Special Brew
Bad Manners - Can Can
No Doubt - Spiderwebs
No Doubt - Just a Girl
The Mighty Mighty Bosstones - The Impression That I Get
Reel Big Fish - Sell Out
Reel Big Fish - Take On Me
Sublime - Santeria | E
Save Ferris - Come On Eileen
Goldfinger - Here in Your Bedroom
Cherry Poppin' Daddies - Zoot Suit Riot
Operation Ivy - Knowledge
Rancid - Time Bomb
Fishbone - Party at Ground Zero
Smash Mouth - Walkin' on the Sun
Catch 22 - Keasbey Nights
The Interrupters - She's Kerosene
The Aquabats - Super Rad!
Streetlight Manifesto - A Better Place, A Better Time
Less Than Jake - All My Best Friends Are Metalheads
`,
};
